package com.example.demo.controller;

import com.example.demo.entity.*;
import com.example.demo.repository.*;
import com.example.demo.service.LedgerService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ledger")
public class LedgerController {

    private final LedgerService ledgerService;
    private final SiteRepository siteRepo;
    private final CardTypeRepository cardRepo;
    private final TransactionRepository txnRepo;
    private final UpiPaymentRepository upiRepo;
    private final UserRepository userRepo;

    public LedgerController(
            LedgerService ledgerService,
            SiteRepository siteRepo,
            CardTypeRepository cardRepo,
            TransactionRepository txnRepo,
            UpiPaymentRepository upiRepo,
            UserRepository userRepo) {
        this.ledgerService = ledgerService;
        this.siteRepo = siteRepo;
        this.cardRepo = cardRepo;
        this.txnRepo = txnRepo;
        this.upiRepo = upiRepo;
        this.userRepo = userRepo;
    }

    private User getCurrentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepo.findByUsername(username)
            .orElseThrow(() -> new RuntimeException("Authenticated user not found"));
    }

    // --- Action Password Verification ---
    @PostMapping("/verify-action-password")
    public ResponseEntity<?> verifyActionPassword(@RequestBody Map<String, String> payload) {
        try {
            ledgerService.validateActionPassword(payload.get("actionPassword"));
            return ResponseEntity.ok(Map.of("valid", true));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("valid", false, "message", "Wrong Action Password!"));
        }
    }

    // --- Sites (User-Scoped + Action-Password Protected Edit/Delete) ---
    @GetMapping("/sites")
    public List<Site> getSites() {
        return siteRepo.findByUserIdAndIsActiveTrue(getCurrentUser().getId());
    }

    @PostMapping("/sites")
    public Site saveSite(@RequestBody Site site) {
        site.setUser(getCurrentUser());
        if (site.getIsActive() == null) site.setIsActive(true);
        return siteRepo.save(site);
    }

    @PutMapping("/sites/{id}")
    public ResponseEntity<?> updateSite(
            @PathVariable Long id,
            @RequestHeader(value = "X-Action-Password", required = false) String actionPassword,
            @RequestBody Map<String, String> payload) {
        try {
            ledgerService.validateActionPassword(actionPassword);
            Site site = siteRepo.findByIdAndUserId(id, getCurrentUser().getId())
                .orElseThrow(() -> new RuntimeException("Site not found"));
            if (payload.get("siteCode") != null && !payload.get("siteCode").isBlank()) {
                site.setSiteCode(payload.get("siteCode").trim().toUpperCase());
            }
            if (payload.get("siteName") != null) {
                site.setSiteName(payload.get("siteName").trim());
            }
            return ResponseEntity.ok(siteRepo.save(site));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Wrong Action Password!"));
        }
    }

    @DeleteMapping("/sites/{id}")
    public ResponseEntity<?> deleteSite(
            @PathVariable Long id,
            @RequestHeader(value = "X-Action-Password", required = false) String actionPassword) {
        try {
            ledgerService.validateActionPassword(actionPassword);
            Site site = siteRepo.findByIdAndUserId(id, getCurrentUser().getId())
                .orElseThrow(() -> new RuntimeException("Site not found"));
            site.setIsActive(false);
            siteRepo.save(site);
            return ResponseEntity.ok(Map.of("deleted", true));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Wrong Action Password!"));
        }
    }

    // --- Card Types (User-Scoped + Action-Password Protected Edit/Delete) ---
    @GetMapping("/cards")
    public List<CardType> getCards() {
        return cardRepo.findByUserIdAndIsActiveTrue(getCurrentUser().getId());
    }

    @PostMapping("/cards")
    public CardType saveCard(@RequestBody CardType card) {
        card.setUser(getCurrentUser());
        if (card.getIsActive() == null) card.setIsActive(true);
        return cardRepo.save(card);
    }

    @PutMapping("/cards/{id}")
    public ResponseEntity<?> updateCard(
            @PathVariable Long id,
            @RequestHeader(value = "X-Action-Password", required = false) String actionPassword,
            @RequestBody Map<String, String> payload) {
        try {
            ledgerService.validateActionPassword(actionPassword);
            CardType card = cardRepo.findByIdAndUserId(id, getCurrentUser().getId())
                .orElseThrow(() -> new RuntimeException("Card not found"));
            if (payload.get("cardName") != null && !payload.get("cardName").isBlank()) {
                card.setCardName(payload.get("cardName").trim().toUpperCase());
            }
            return ResponseEntity.ok(cardRepo.save(card));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Wrong Action Password!"));
        }
    }

    @DeleteMapping("/cards/{id}")
    public ResponseEntity<?> deleteCard(
            @PathVariable Long id,
            @RequestHeader(value = "X-Action-Password", required = false) String actionPassword) {
        try {
            ledgerService.validateActionPassword(actionPassword);
            CardType card = cardRepo.findByIdAndUserId(id, getCurrentUser().getId())
                .orElseThrow(() -> new RuntimeException("Card not found"));
            card.setIsActive(false);
            cardRepo.save(card);
            return ResponseEntity.ok(Map.of("deleted", true));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Wrong Action Password!"));
        }
    }

    // --- Daily Balances ---
    @GetMapping("/balances")
    public List<DailySiteBalance> getBalances(@RequestParam String date) {
        return ledgerService.getOrInitDailyBalances(LocalDate.parse(date));
    }

    @PutMapping("/balances/opening")
    public DailySiteBalance updateOpening(@RequestBody Map<String, Object> payload) {
        LocalDate date = LocalDate.parse(payload.get("date").toString());
        Long siteId = Long.valueOf(payload.get("siteId").toString());
        BigDecimal opening = new BigDecimal(payload.get("openingBalance").toString());
        return ledgerService.updateOpeningBalance(date, siteId, opening);
    }

    @PostMapping("/balances/close-day")
    public List<DailySiteBalance> closeDay(@RequestParam String date) {
        return ledgerService.closeDayAndRollover(LocalDate.parse(date));
    }

    // --- Transactions (Scoped to logged-in user) ---
    @GetMapping("/transactions")
    public List<Transaction> getTransactions(@RequestParam String date) {
        return txnRepo.findByUserIdAndTxnDateOrderByIdAsc(getCurrentUser().getId(), LocalDate.parse(date));
    }

    @GetMapping("/transactions/range")
    public List<Transaction> getTransactionsRange(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end) {
        LocalDate effectiveFrom = from != null ? from : start;
        LocalDate effectiveTo = to != null ? to : end;
        return ledgerService.getTransactionsByRange(effectiveFrom, effectiveTo);
    }

    @PostMapping("/transactions")
    public Transaction addTransaction(@RequestBody Map<String, Object> payload) {
        return ledgerService.createTransaction(payload);
    }

    @PutMapping("/transactions/{id}")
    public ResponseEntity<?> updateTransaction(
            @PathVariable Long id,
            @RequestHeader(value = "X-Action-Password", required = false) String actionPassword,
            @RequestBody Map<String, Object> payload) {
        try {
            Transaction updated = ledgerService.updateTransaction(id, payload, actionPassword);
            return ResponseEntity.ok(updated);
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Wrong Action Password!"));
        }
    }

    @DeleteMapping("/transactions/{id}")
    public ResponseEntity<?> deleteTransaction(
            @PathVariable Long id,
            @RequestHeader(value = "X-Action-Password", required = false) String actionPassword) {
        try {
            ledgerService.deleteTransaction(id, actionPassword);
            return ResponseEntity.ok(Map.of("deleted", true));
        } catch (SecurityException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", "Wrong Action Password!"));
        }
    }

    @PutMapping("/transactions/{id}/settle-our-side")
    public Transaction settleOurSide(@PathVariable Long id, @RequestBody Map<String, Object> payload) {
        BigDecimal amount = new BigDecimal(payload.get("paidAmount").toString());
        return ledgerService.settleOurSidePending(id, amount);
    }

    // --- Pending & Holds (Scoped to logged-in user) ---
    @GetMapping("/pending")
    public List<Transaction> getPendingTransactions() {
        return txnRepo.findByUserIdAndStatusNotOrderByTxnDateDesc(getCurrentUser().getId(), "PAID")
            .stream()
            .filter(t -> t.getClientPendingAmount().compareTo(BigDecimal.ZERO) > 0
                      || t.getOurPendingAmount().compareTo(BigDecimal.ZERO) > 0)
            .toList();
    }

    @PostMapping("/pending/{id}/settle-our-side")
    public Transaction settleOurSidePost(@PathVariable Long id, @RequestBody Map<String, Object> payload) {
        Object rawAmt = payload.containsKey("amount") ? payload.get("amount") : payload.get("paidAmount");
        BigDecimal amount = new BigDecimal(rawAmt.toString());
        return ledgerService.settleOurSidePending(id, amount);
    }

    // --- UPI Payments (Scoped to logged-in user) ---
    @GetMapping("/upi")
    public List<UpiPayment> getUpiPayments(@RequestParam String date) {
        return upiRepo.findByUserIdAndPaymentDateOrderByIdAsc(getCurrentUser().getId(), LocalDate.parse(date));
    }

    @GetMapping("/upi/range")
    public List<UpiPayment> getUpiRange(@RequestParam String start, @RequestParam String end) {
        return upiRepo.findByUserIdAndPaymentDateBetweenOrderByPaymentDateAscIdAsc(
            getCurrentUser().getId(), LocalDate.parse(start), LocalDate.parse(end));
    }

    @PostMapping("/upi")
    public UpiPayment addUpiPayment(@RequestBody Map<String, Object> payload) {
        return ledgerService.recordUpiPayment(payload);
    }
    @PostMapping("/transactions/{id}/repay")
    public ResponseEntity<Transaction> repayMoneySend(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body) {
        BigDecimal amount = new BigDecimal(body.get("amount").toString());
        String notes = body.getOrDefault("notes", "").toString();
        return ResponseEntity.ok(ledgerService.recordMoneySendRepayment(id, amount, notes));
    }
}
