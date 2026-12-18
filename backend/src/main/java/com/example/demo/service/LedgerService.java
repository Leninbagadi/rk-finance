package com.example.demo.service;

import com.example.demo.entity.*;
import com.example.demo.repository.*;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class LedgerService {

    private final SiteRepository siteRepo;
    private final DailySiteBalanceRepository balanceRepo;
    private final TransactionRepository txnRepo;
    private final UpiPaymentRepository upiRepo;
    private final UserRepository userRepo;
    private final PasswordEncoder passwordEncoder;

    public LedgerService(
            SiteRepository siteRepo,
            DailySiteBalanceRepository balanceRepo,
            TransactionRepository txnRepo,
            UpiPaymentRepository upiRepo,
            UserRepository userRepo,
            PasswordEncoder passwordEncoder) {
        this.siteRepo = siteRepo;
        this.balanceRepo = balanceRepo;
        this.txnRepo = txnRepo;
        this.upiRepo = upiRepo;
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
    }

    private User getCurrentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepo.findByUsername(username)
            .orElseThrow(() -> new RuntimeException("Authenticated user not found"));
    }

    public void validateActionPassword(String providedPassword) {
        User currentUser = getCurrentUser();
        if (providedPassword == null || !passwordEncoder.matches(providedPassword, currentUser.getActionPasswordHash())) {
            throw new SecurityException("Invalid Action Password. Edit/Delete unauthorized.");
        }
    }

    public List<Transaction> getTransactionsByRange(LocalDate fromDate, LocalDate toDate) {
        Long userId = getCurrentUser().getId();
        if (fromDate != null && toDate != null) {
            return txnRepo.findByUserIdAndTxnDateBetweenOrderByIdAsc(userId, fromDate, toDate);
        } else if (fromDate != null) {
            return txnRepo.findByUserIdAndTxnDateGreaterThanEqualOrderByIdAsc(userId, fromDate);
        } else if (toDate != null) {
            return txnRepo.findByUserIdAndTxnDateLessThanEqualOrderByIdAsc(userId, toDate);
        }
        return txnRepo.findByUserIdOrderByIdAsc(userId);
    }

    // 1. Ensure daily balances exist for a date (Scoped to current user)
    @Transactional
    public List<DailySiteBalance> getOrInitDailyBalances(LocalDate date) {
        User user = getCurrentUser();
        List<Site> activeSites = siteRepo.findByUserIdAndIsActiveTrue(user.getId());
        List<DailySiteBalance> result = new ArrayList<>();

        for (Site site : activeSites) {
            DailySiteBalance bal = balanceRepo.findByUserIdAndLedgerDateAndSiteId(user.getId(), date, site.getId())
                .orElseGet(() -> {
                    DailySiteBalance newBal = new DailySiteBalance();
                    newBal.setUser(user);
                    newBal.setLedgerDate(date);
                    newBal.setSite(site);
                    BigDecimal prevClose = balanceRepo
                        .findTopByUserIdAndSiteIdAndLedgerDateBeforeOrderByLedgerDateDesc(user.getId(), site.getId(), date)
                        .map(DailySiteBalance::getClosingBalance)
                        .orElse(BigDecimal.ZERO);
                    newBal.setOpeningBalance(prevClose);
                    newBal.setBlockedHoldAmount(BigDecimal.ZERO);
                    newBal.setClosingBalance(prevClose);
                    return balanceRepo.save(newBal);
                });
            result.add(bal);
        }
        return result;
    }

    // 2. Update Opening Balance manually if needed & recalculate closing
    @Transactional
    public DailySiteBalance updateOpeningBalance(LocalDate date, Long siteId, BigDecimal openingBalance) {
        User user = getCurrentUser();
        getOrInitDailyBalances(date);

        DailySiteBalance bal = balanceRepo.findByUserIdAndLedgerDateAndSiteId(user.getId(), date, siteId)
            .orElseThrow(() -> new RuntimeException("Site balance record not found"));
        bal.setOpeningBalance(openingBalance);
        balanceRepo.save(bal);
        recalculateSiteClosingBalance(date, siteId);
        return balanceRepo.findByUserIdAndLedgerDateAndSiteId(user.getId(), date, siteId).get();
    }

    // 3. Create Swipe, Money Send, or Site-to-Site Transfer Transaction
    @Transactional
    public Transaction createTransaction(Map<String, Object> payload) {
        User user = getCurrentUser();
        LocalDate date = LocalDate.parse(payload.get("txnDate").toString());
        Long siteId = Long.valueOf(payload.get("siteId").toString());
        Site site = siteRepo.findByIdAndUserId(siteId, user.getId())
            .orElseThrow(() -> new RuntimeException("Site not found"));

        getOrInitDailyBalances(date);
        String rawType = payload.get("scenarioType").toString().toUpperCase();

        if ("MONEY_SEND".equals(rawType)) {
            BigDecimal principal = new BigDecimal(payload.get("amountSwiped").toString());
            BigDecimal interestPct = new BigDecimal(payload.getOrDefault("interestPct", "0").toString());
            BigDecimal interestAmount = payload.get("interestAmount") != null && !payload.get("interestAmount").toString().isBlank()
                ? new BigDecimal(payload.get("interestAmount").toString())
                : principal.multiply(interestPct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
            BigDecimal transferCharge = new BigDecimal(payload.getOrDefault("transferCharge", "0").toString());
            DailySiteBalance siteBal = balanceRepo.findByUserIdAndLedgerDateAndSiteId(user.getId(), date, siteId)
                    .orElseThrow(() -> new RuntimeException("Site balance not found"));
                BigDecimal totalRequired = principal.add(transferCharge);
                if (siteBal.getClosingBalance().compareTo(totalRequired) < 0) {
                    throw new IllegalArgumentException(
                        "Insufficient balance in " + site.getSiteCode() +
                        ". Available: ₹" + siteBal.getClosingBalance() +
                        ", Required: ₹" + totalRequired
                    );
                }
            BigDecimal totalDue = principal.add(interestAmount);
            BigDecimal initialRepaid = new BigDecimal(payload.getOrDefault("repaidAmount", "0").toString());
            BigDecimal pending = totalDue.subtract(initialRepaid).max(BigDecimal.ZERO);

            String status = pending.compareTo(BigDecimal.ZERO) == 0 ? "SETTLED"
                : initialRepaid.compareTo(BigDecimal.ZERO) > 0 ? "PARTIAL" : "PENDING";

            Long targetSiteId = payload.get("targetSiteId") != null && !payload.get("targetSiteId").toString().isBlank()
                ? Long.valueOf(payload.get("targetSiteId").toString())
                : null;
            Site targetSite = targetSiteId != null
                ? siteRepo.findByIdAndUserId(targetSiteId, user.getId()).orElse(null)
                : null;

            Transaction txn = new Transaction();
            txn.setUser(user);
            txn.setTxnDate(date);
            txn.setCustomerName(payload.get("customerName").toString());
            txn.setAmountSwiped(principal);
            txn.setSite(site);
            txn.setTargetSite(targetSite);
            txn.setCardType("TRANSFER");
            txn.setSiteChargePct(BigDecimal.ZERO);
            txn.setMySidePct(interestPct);
            txn.setTransferCharge(transferCharge);
            txn.setSiteGiven(transferCharge);
            txn.setMySideAmount(interestAmount);
            txn.setCustomerSent(principal);
            txn.setBenefitProfit(interestAmount);
            txn.setInterestPct(interestPct);
            txn.setInterestAmount(interestAmount);
            txn.setRepaidAmount(initialRepaid);
            txn.setScenarioType("MONEY_SEND");
            txn.setClientPendingAmount(pending);
            txn.setOurPendingAmount(BigDecimal.ZERO);
            txn.setSitePendingAmount(BigDecimal.ZERO);
            txn.setStatus(status);
            txn.setSettledFromPending("SETTLED".equals(status));
            if ("SETTLED".equals(status)) txn.setSettledAt(LocalDateTime.now());
            txn.setNotes(payload.getOrDefault("notes", "").toString());

            Transaction saved = txnRepo.save(txn);
            recalculateSiteClosingBalance(date, siteId);
            if (targetSite != null && !targetSite.getId().equals(siteId)) {
                recalculateSiteClosingBalance(date, targetSite.getId());
            }
            return saved;
        }

        if ("SITE_TRANSFER".equals(rawType)) {
            Long targetSiteId = Long.valueOf(payload.get("targetSiteId").toString());
            if (siteId.equals(targetSiteId)) {
                throw new IllegalArgumentException("Sending site and receiving site cannot be the same.");
            }
            Site targetSite = siteRepo.findByIdAndUserId(targetSiteId, user.getId())
                .orElseThrow(() -> new RuntimeException("Receiving site not found"));

            BigDecimal amount = new BigDecimal(payload.get("amountSwiped").toString());
            BigDecimal transferCharge = new BigDecimal(payload.getOrDefault("transferCharge", "0").toString());

            Transaction txn = new Transaction();
            txn.setUser(user);
            txn.setTxnDate(date);
            txn.setCustomerName(payload.getOrDefault("customerName", site.getSiteCode() + " → " + targetSite.getSiteCode()).toString());
            txn.setAmountSwiped(amount);
            txn.setSite(site);              // Sending site (deducted)
            txn.setTargetSite(targetSite);  // Receiving site (added)
            txn.setCardType("SITE_TRF");
            txn.setSiteChargePct(BigDecimal.ZERO);
            txn.setMySidePct(BigDecimal.ZERO);
            txn.setTransferCharge(transferCharge);
            txn.setSiteGiven(transferCharge);
            txn.setMySideAmount(BigDecimal.ZERO);
            txn.setCustomerSent(amount);
            txn.setBenefitProfit(BigDecimal.ZERO);
            txn.setScenarioType("SITE_TRANSFER");
            txn.setClientPendingAmount(BigDecimal.ZERO);
            txn.setOurPendingAmount(BigDecimal.ZERO);
            txn.setSitePendingAmount(BigDecimal.ZERO);
            txn.setStatus("SETTLED");
            txn.setSettledFromPending(false);
            txn.setNotes(payload.getOrDefault("notes", "").toString());

            Transaction saved = txnRepo.save(txn);
            recalculateSiteClosingBalance(date, siteId);
            recalculateSiteClosingBalance(date, targetSiteId);
            return saved;
        }

        BigDecimal amountSwiped = new BigDecimal(payload.get("amountSwiped").toString());
        BigDecimal siteChargePct = new BigDecimal(payload.get("siteChargePct").toString());
        BigDecimal mySidePct = new BigDecimal(payload.get("mySidePct").toString());
        BigDecimal transferCharge = new BigDecimal(payload.getOrDefault("transferCharge", "0").toString());

        BigDecimal hundred = new BigDecimal("100");
        BigDecimal siteFeeOnly = amountSwiped.multiply(siteChargePct).divide(hundred, 2, RoundingMode.HALF_UP);
        BigDecimal siteGiven = siteFeeOnly.add(transferCharge);
        BigDecimal mySideAmount = amountSwiped.multiply(mySidePct).divide(hundred, 2, RoundingMode.HALF_UP);
        BigDecimal benefitProfit = mySideAmount.subtract(siteFeeOnly);

        BigDecimal customerSent;
        BigDecimal clientPending = BigDecimal.ZERO;
        BigDecimal ourPending = BigDecimal.ZERO;
        BigDecimal sitePending = BigDecimal.ZERO;
        String status;
        String normalizedScenario;

        switch (rawType) {
            case "PAID":
                customerSent = amountSwiped.subtract(mySideAmount).subtract(transferCharge);
                status = "PAID";
                normalizedScenario = "PAID";
                break;

            case "UPI_PAYMENT":
            case "FULL_TRANSFER_UPI":
                customerSent = amountSwiped;
                clientPending = BigDecimal.ZERO;
                benefitProfit = mySideAmount.subtract(siteFeeOnly).add(transferCharge);
                status = "UPI_PAYMENT";
                normalizedScenario = "UPI_PAYMENT";
                break;

            case "PROCESSING":
            case "SITE_BLOCKED":
                customerSent = BigDecimal.ZERO;
                ourPending = amountSwiped.subtract(mySideAmount).subtract(transferCharge);
                status = "PROCESSING";
                normalizedScenario = "PROCESSING";
                break;

            case "PENDING":
            case "PENDING_TWO_SIDED":
            default:
                customerSent = amountSwiped.subtract(mySideAmount).subtract(transferCharge);
                clientPending = mySideAmount.add(transferCharge);
                status = "PENDING";
                normalizedScenario = "PENDING";
                break;
        }

        Transaction txn = new Transaction();
        txn.setUser(user);
        txn.setTxnDate(date);
        txn.setCustomerName(payload.get("customerName").toString());
        txn.setAmountSwiped(amountSwiped);
        txn.setSite(site);
        txn.setCardType(payload.get("cardType").toString());
        txn.setSiteChargePct(siteChargePct);
        txn.setMySidePct(mySidePct);
        txn.setTransferCharge(transferCharge);
        txn.setSiteGiven(siteGiven);
        txn.setMySideAmount(mySideAmount);
        txn.setCustomerSent(customerSent);
        txn.setBenefitProfit(benefitProfit);
        txn.setScenarioType(normalizedScenario);
        txn.setClientPendingAmount(clientPending);
        txn.setOurPendingAmount(ourPending);
        txn.setSitePendingAmount(sitePending);
        txn.setStatus(status);
        txn.setSettledFromPending(false);
        txn.setNotes(payload.getOrDefault("notes", "").toString());

        Transaction saved = txnRepo.save(txn);

        if ("UPI_PAYMENT".equals(status)) {
            UpiPayment upi = new UpiPayment();
            upi.setUser(user);
            upi.setPaymentDate(date);
            upi.setTransaction(saved);
            upi.setCustomerName(saved.getCustomerName());
            upi.setAmountReceived(mySideAmount.add(transferCharge));
            upi.setUpiApp(payload.getOrDefault("upiApp", "UPI").toString());
            upi.setReferenceNo(payload.getOrDefault("referenceNo", "").toString());
            upi.setRemarks("Direct UPI Payment (Swipe ₹" + amountSwiped + ")");
            upiRepo.save(upi);
        }

        recalculateSiteClosingBalance(date, siteId);
        return saved;
    }

    // 4. Authenticated Edit Transaction (Scoped to current user)
    @Transactional
    public Transaction updateTransaction(Long txnId, Map<String, Object> payload, String providedPassword) {
        validateActionPassword(providedPassword);
        User user = getCurrentUser();

        Transaction txn = txnRepo.findByIdAndUserId(txnId, user.getId())
            .orElseThrow(() -> new RuntimeException("Transaction not found"));

        Long oldSiteId = txn.getSite().getId();
        Long oldTargetSiteId = txn.getTargetSite() != null ? txn.getTargetSite().getId() : null;
        LocalDate oldDate = txn.getTxnDate();
        String previousStatus = txn.getStatus();

        Long newSiteId = Long.valueOf(payload.get("siteId").toString());
        Site newSite = siteRepo.findByIdAndUserId(newSiteId, user.getId())
            .orElseThrow(() -> new RuntimeException("Site not found"));

        // Preserve MONEY_SEND permanently across repeated edits
        String reqScenario = payload.getOrDefault("scenarioType", "").toString();
        boolean isMoneySend = "MONEY_SEND".equalsIgnoreCase(txn.getScenarioType())
                || "TRANSFER".equalsIgnoreCase(txn.getCardType())
                || "MONEY_SEND".equalsIgnoreCase(reqScenario);

        if (isMoneySend) {
            BigDecimal principal = new BigDecimal(payload.get("amountSwiped").toString());
            BigDecimal interestPct = new BigDecimal(payload.getOrDefault("interestPct", "0").toString());
            BigDecimal interestAmount = payload.get("interestAmount") != null && !payload.get("interestAmount").toString().isBlank()
                ? new BigDecimal(payload.get("interestAmount").toString())
                : principal.multiply(interestPct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
            BigDecimal transferCharge = new BigDecimal(payload.getOrDefault("transferCharge", "0").toString());
            BigDecimal repaid = new BigDecimal(payload.getOrDefault("repaidAmount", "0").toString());
            BigDecimal totalDue = principal.add(interestAmount);
            BigDecimal pending = totalDue.subtract(repaid).max(BigDecimal.ZERO);

            String newStatus = pending.compareTo(BigDecimal.ZERO) == 0 ? "SETTLED"
                : repaid.compareTo(BigDecimal.ZERO) > 0 ? "PARTIAL" : "PENDING";

            Long targetSiteId = payload.get("targetSiteId") != null && !payload.get("targetSiteId").toString().isBlank()
                ? Long.valueOf(payload.get("targetSiteId").toString())
                : newSiteId;
            Site targetSite = siteRepo.findByIdAndUserId(targetSiteId, user.getId())
                .orElse(newSite);

            txn.setCustomerName(payload.get("customerName").toString());
            txn.setAmountSwiped(principal);
            txn.setSite(newSite);
            txn.setTargetSite(targetSite);
            txn.setCardType("TRANSFER");
            txn.setScenarioType("MONEY_SEND");
            txn.setSiteChargePct(BigDecimal.ZERO);
            txn.setMySidePct(interestPct);
            txn.setTransferCharge(transferCharge);
            txn.setSiteGiven(transferCharge);
            txn.setMySideAmount(interestAmount);
            txn.setCustomerSent(principal);
            txn.setBenefitProfit(interestAmount);
            txn.setInterestPct(interestPct);
            txn.setInterestAmount(interestAmount);
            txn.setRepaidAmount(repaid);
            txn.setClientPendingAmount(pending);
            txn.setOurPendingAmount(BigDecimal.ZERO);
            txn.setStatus(newStatus);
            txn.setSettledFromPending("SETTLED".equals(newStatus));
            if ("SETTLED".equals(newStatus) && txn.getSettledAt() == null) {
                txn.setSettledAt(LocalDateTime.now());
            }
            if (payload.containsKey("notes")) {
                txn.setNotes(payload.get("notes").toString());
            }

            Transaction saved = txnRepo.save(txn);
            getOrInitDailyBalances(oldDate);

            Set<Long> affectedSites = new HashSet<>();
            affectedSites.add(oldSiteId);
            affectedSites.add(newSiteId);
            if (oldTargetSiteId != null) affectedSites.add(oldTargetSiteId);
            affectedSites.add(targetSiteId);
            for (Long sId : affectedSites) {
                recalculateSiteClosingBalance(oldDate, sId);
            }
            return saved;
        }

        BigDecimal amountSwiped = new BigDecimal(payload.get("amountSwiped").toString());
        BigDecimal siteChargePct = new BigDecimal(payload.get("siteChargePct").toString());
        BigDecimal mySidePct = new BigDecimal(payload.get("mySidePct").toString());
        BigDecimal transferCharge = new BigDecimal(payload.getOrDefault("transferCharge", "0").toString());
        String newStatus = payload.get("status").toString().toUpperCase();

        BigDecimal hundred = new BigDecimal("100");
        BigDecimal siteFeeOnly = amountSwiped.multiply(siteChargePct).divide(hundred, 2, RoundingMode.HALF_UP);
        BigDecimal siteGiven = siteFeeOnly.add(transferCharge);
        BigDecimal mySideAmount = amountSwiped.multiply(mySidePct).divide(hundred, 2, RoundingMode.HALF_UP);
        BigDecimal benefitProfit = mySideAmount.subtract(siteFeeOnly);
        BigDecimal feeDue = mySideAmount.add(transferCharge);

        txn.setCustomerName(payload.get("customerName").toString());
        txn.setAmountSwiped(amountSwiped);
        txn.setSite(newSite);
        txn.setCardType(payload.get("cardType").toString());
        txn.setSiteChargePct(siteChargePct);
        txn.setMySidePct(mySidePct);
        txn.setTransferCharge(transferCharge);
        txn.setSiteGiven(siteGiven);
        txn.setMySideAmount(mySideAmount);
        txn.setBenefitProfit(benefitProfit);

        switch (newStatus) {
            case "PAID":
                txn.setCustomerSent(amountSwiped.subtract(mySideAmount).subtract(transferCharge));
                txn.setClientPendingAmount(BigDecimal.ZERO);
                txn.setOurPendingAmount(BigDecimal.ZERO);
                txn.setStatus("PAID");
                txn.setScenarioType("PAID");
                break;

            case "UPI_PAYMENT":
                boolean wasPending = "PENDING".equals(previousStatus)
                        || "PROCESSING".equals(previousStatus)
                        || "BLOCKED".equals(previousStatus)
                        || "PARTIAL".equals(previousStatus);

                txn.setCustomerSent(amountSwiped);
                txn.setClientPendingAmount(BigDecimal.ZERO);
                txn.setOurPendingAmount(BigDecimal.ZERO);
                txn.setBenefitProfit(mySideAmount.subtract(siteFeeOnly).add(transferCharge));
                txn.setStatus("UPI_PAYMENT");
                txn.setScenarioType("UPI_PAYMENT");

                if (!"UPI_PAYMENT".equals(previousStatus)) {
                    txn.setSettledFromPending(wasPending);
                    txn.setSettledAt(LocalDateTime.now());
                    String existingNotes = txn.getNotes() != null ? txn.getNotes().trim() : "";
                    String auditNote = wasPending ? "Cleared Pending via UPI" : "Paid via UPI";
                    txn.setNotes(existingNotes.isEmpty() ? auditNote : existingNotes + " | " + auditNote);

                    UpiPayment upi = new UpiPayment();
                    upi.setUser(user);
                    String payDate = payload.getOrDefault("paymentDate", oldDate.toString()).toString();
                    upi.setPaymentDate(LocalDate.parse(payDate));
                    upi.setTransaction(txn);
                    upi.setCustomerName(txn.getCustomerName());
                    upi.setAmountReceived(feeDue);
                    upi.setUpiApp(payload.getOrDefault("upiApp", "UPI").toString());
                    upi.setReferenceNo(payload.getOrDefault("referenceNo", "").toString());
                    upi.setRemarks(wasPending
                            ? "Cleared Pending via UPI (Ledger Date: " + oldDate + ")"
                            : "Direct UPI Payment");
                    upiRepo.save(upi);
                }
                break;

            case "PROCESSING":
                txn.setCustomerSent(BigDecimal.ZERO);
                txn.setClientPendingAmount(BigDecimal.ZERO);
                txn.setOurPendingAmount(amountSwiped.subtract(mySideAmount).subtract(transferCharge));
                txn.setStatus("PROCESSING");
                txn.setScenarioType("PROCESSING");
                break;

            case "PENDING":
            default:
                txn.setCustomerSent(amountSwiped.subtract(mySideAmount).subtract(transferCharge));
                txn.setClientPendingAmount(feeDue);
                txn.setOurPendingAmount(BigDecimal.ZERO);
                txn.setStatus("PENDING");
                txn.setScenarioType("PENDING");
                txn.setSettledFromPending(false);
                break;
        }

        Transaction saved = txnRepo.save(txn);

        getOrInitDailyBalances(oldDate);
        recalculateSiteClosingBalance(oldDate, oldSiteId);
        if (!oldSiteId.equals(newSiteId)) {
            recalculateSiteClosingBalance(oldDate, newSiteId);
        }

        return saved;
    }

    // 5. Authenticated Delete Transaction
    @Transactional
    public void deleteTransaction(Long txnId, String providedPassword) {
        validateActionPassword(providedPassword);
        User user = getCurrentUser();

        Transaction txn = txnRepo.findByIdAndUserId(txnId, user.getId())
            .orElseThrow(() -> new RuntimeException("Transaction not found"));

        LocalDate date = txn.getTxnDate();
        Long siteId = txn.getSite().getId();
        Long targetSiteId = txn.getTargetSite() != null ? txn.getTargetSite().getId() : null;

        List<UpiPayment> linkedUpis = upiRepo.findByTransactionId(txnId);
        if (!linkedUpis.isEmpty()) {
            upiRepo.deleteAll(linkedUpis);
        }

        txnRepo.delete(txn);
        recalculateSiteClosingBalance(date, siteId);
        if (targetSiteId != null && !targetSiteId.equals(siteId)) {
            recalculateSiteClosingBalance(date, targetSiteId);
        }
    }

    // 6. Record UPI Payment Received (Scoped to current user)
    @Transactional
    public UpiPayment recordUpiPayment(Map<String, Object> payload) {
        User user = getCurrentUser();
        LocalDate date = LocalDate.parse(payload.get("paymentDate").toString());
        BigDecimal amount = new BigDecimal(payload.get("amountReceived").toString());

        UpiPayment upi = new UpiPayment();
        upi.setUser(user);
        upi.setPaymentDate(date);
        upi.setCustomerName(payload.get("customerName").toString());
        upi.setAmountReceived(amount);
        upi.setUpiApp(payload.get("upiApp").toString());
        upi.setReferenceNo(payload.getOrDefault("referenceNo", "").toString());
        String customRemarks = payload.getOrDefault("remarks", "").toString();

        if (payload.get("transactionId") != null && !payload.get("transactionId").toString().isEmpty()) {
            Long txnId = Long.valueOf(payload.get("transactionId").toString());
            Transaction txn = txnRepo.findByIdAndUserId(txnId, user.getId())
                .orElseThrow(() -> new RuntimeException("Transaction not found"));
            upi.setTransaction(txn);

            BigDecimal remaining = txn.getClientPendingAmount().subtract(amount).max(BigDecimal.ZERO);
            txn.setClientPendingAmount(remaining);
            if (remaining.compareTo(BigDecimal.ZERO) == 0 && txn.getOurPendingAmount().compareTo(BigDecimal.ZERO) == 0) {
                txn.setStatus("UPI_PAYMENT");
                txn.setSettledFromPending(true);
                txn.setSettledAt(LocalDateTime.now());
            } else {
                txn.setStatus("PARTIAL");
            }
            txnRepo.save(txn);

            if (customRemarks.isEmpty()) {
                customRemarks = "Cleared Pending via UPI (Ledger Date: " + txn.getTxnDate() + ")";
            }
        }

        upi.setRemarks(customRemarks);
        return upiRepo.save(upi);
    }

    // 7. Clear Our Side Pending / Release Blocked Site Hold
    @Transactional
    public Transaction settleOurSidePending(Long txnId, BigDecimal paidAmount) {
        User user = getCurrentUser();
        Transaction txn = txnRepo.findByIdAndUserId(txnId, user.getId())
            .orElseThrow(() -> new RuntimeException("Transaction not found"));
        BigDecimal remaining = txn.getOurPendingAmount().subtract(paidAmount).max(BigDecimal.ZERO);
        txn.setOurPendingAmount(remaining);
        txn.setCustomerSent(txn.getCustomerSent().add(paidAmount));

        if (remaining.compareTo(BigDecimal.ZERO) == 0 && txn.getClientPendingAmount().compareTo(BigDecimal.ZERO) == 0) {
            txn.setStatus("PAID");
        } else {
            txn.setStatus("PARTIAL");
        }
        Transaction saved = txnRepo.save(txn);
        recalculateSiteClosingBalance(txn.getTxnDate(), txn.getSite().getId());
        return saved;
    }

    // 7b. Record Partial or Full Repayment for a MONEY_SEND Transaction
    @Transactional
    public Transaction recordMoneySendRepayment(Long txnId, BigDecimal paymentAmount, String notes) {
        User user = getCurrentUser();
        Transaction txn = txnRepo.findByIdAndUserId(txnId, user.getId())
            .orElseThrow(() -> new RuntimeException("Transaction not found"));

        if (!"MONEY_SEND".equals(txn.getScenarioType())) {
            throw new IllegalArgumentException("Not a MONEY_SEND transaction");
        }

        BigDecimal newRepaid = txn.getRepaidAmount().add(paymentAmount);
        BigDecimal totalDue = txn.getAmountSwiped().add(txn.getInterestAmount());
        BigDecimal remaining = totalDue.subtract(newRepaid).max(BigDecimal.ZERO);

        txn.setRepaidAmount(newRepaid);
        txn.setClientPendingAmount(remaining);

        if (remaining.compareTo(BigDecimal.ZERO) == 0) {
            txn.setStatus("SETTLED");
            txn.setSettledFromPending(true);
            txn.setSettledAt(LocalDateTime.now());
        } else {
            txn.setStatus("PARTIAL");
        }

        if (notes != null && !notes.isBlank()) {
            String existing = txn.getNotes() != null ? txn.getNotes().trim() : "";
            txn.setNotes(existing.isEmpty() ? notes : existing + " | " + notes);
        }

        Transaction saved = txnRepo.save(txn);
        recalculateSiteClosingBalance(txn.getTxnDate(), txn.getSite().getId());
        if (txn.getTargetSite() != null && !txn.getTargetSite().getId().equals(txn.getSite().getId())) {
            recalculateSiteClosingBalance(txn.getTxnDate(), txn.getTargetSite().getId());
        }
        return saved;
    }

    // 8. Recalculate Site Closing Balance
    @Transactional
    public void recalculateSiteClosingBalance(LocalDate date, Long siteId) {
        Long userId = getCurrentUser().getId();
        DailySiteBalance bal = balanceRepo.findByUserIdAndLedgerDateAndSiteId(userId, date, siteId)
            .orElseThrow(() -> new RuntimeException("Balance not found"));

        List<Transaction> dayTxns = txnRepo.findByUserIdAndTxnDateOrderByIdAsc(userId, date).stream()
            .filter(t -> t.getSite().getId().equals(siteId)
                || (t.getTargetSite() != null && t.getTargetSite().getId().equals(siteId)))
            .toList();

        BigDecimal netChange = BigDecimal.ZERO;
        BigDecimal totalBlocked = BigDecimal.ZERO;

        for (Transaction t : dayTxns) {
            if ("SITE_TRANSFER".equals(t.getScenarioType())) {
                if (t.getSite().getId().equals(siteId)) {
                    netChange = netChange.subtract(t.getAmountSwiped()).subtract(t.getTransferCharge());
                }
                if (t.getTargetSite() != null && t.getTargetSite().getId().equals(siteId)) {
                    netChange = netChange.add(t.getAmountSwiped());
                }
                continue;
            }
            if ("MONEY_SEND".equals(t.getScenarioType())) {
                Long sentSiteId = t.getSite().getId();
                Long receivedSiteId = t.getTargetSite() != null ? t.getTargetSite().getId() : sentSiteId;

                if (sentSiteId.equals(siteId)) {
                    // Outflow from sending site (e.g., FI): principal + transfer charge
                    netChange = netChange
                        .subtract(t.getAmountSwiped())
                        .subtract(t.getTransferCharge());
                }
                if (receivedSiteId.equals(siteId)) {
                    // Inflow to receiving site (e.g., PI): repaid amount
                    netChange = netChange.add(t.getRepaidAmount());
                }
                continue;
            }
            boolean isHeld = ("PROCESSING".equals(t.getStatus()) || "SITE_BLOCKED".equals(t.getScenarioType()))
                    && t.getOurPendingAmount().compareTo(BigDecimal.ZERO) > 0;
            if (isHeld) {
                BigDecimal heldInSite = t.getAmountSwiped().subtract(t.getSiteGiven());
                totalBlocked = totalBlocked.add(heldInSite);
                netChange = netChange.add(heldInSite);
            } else {
                BigDecimal siteInflow = t.getAmountSwiped().subtract(t.getSiteGiven());
                netChange = netChange.add(siteInflow.subtract(t.getCustomerSent()));
            }
        }

        bal.setBlockedHoldAmount(totalBlocked);
        bal.setClosingBalance(bal.getOpeningBalance().add(netChange));
        balanceRepo.save(bal);
    }

    // 9. Close Day & Carry Forward Tomorrow's Opening Balance
    @Transactional
    public List<DailySiteBalance> closeDayAndRollover(LocalDate date) {
        List<DailySiteBalance> todayBalances = getOrInitDailyBalances(date);
        for (DailySiteBalance b : todayBalances) {
            b.setIsDayClosed(true);
            balanceRepo.save(b);
        }
        return getOrInitDailyBalances(date.plusDays(1));
    }
}