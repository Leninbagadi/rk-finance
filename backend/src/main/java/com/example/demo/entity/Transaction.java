package com.example.demo.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "transactions")
public class Transaction {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonIgnore
    private User user;
    
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "target_site_id")
    private Site targetSite;

    public Site getTargetSite() { return targetSite; }
    public void setTargetSite(Site targetSite) { this.targetSite = targetSite; }

    @Column(name = "txn_date", nullable = false)
    private LocalDate txnDate;

    @Column(name = "customer_name", nullable = false, length = 100)
    private String customerName;

    @Column(name = "amount_swiped", nullable = false, precision = 15, scale = 2)
    private BigDecimal amountSwiped;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "site_id", nullable = false)
    private Site site;

    @Column(name = "card_type", nullable = false, length = 20)
    private String cardType;

    @Column(name = "site_charge_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal siteChargePct;

    @Column(name = "my_side_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal mySidePct;

    @Column(name = "transfer_charge", nullable = false, precision = 10, scale = 2)
    private BigDecimal transferCharge = BigDecimal.ZERO;

    @Column(name = "site_given", nullable = false, precision = 15, scale = 2)
    private BigDecimal siteGiven;

    @Column(name = "my_side_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal mySideAmount;

    @Column(name = "customer_sent", nullable = false, precision = 15, scale = 2)
    private BigDecimal customerSent;

    @Column(name = "benefit_profit", nullable = false, precision = 15, scale = 2)
    private BigDecimal benefitProfit;

    @Column(name = "scenario_type", nullable = false, length = 30)
    private String scenarioType;

    @Column(name = "client_pending_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal clientPendingAmount = BigDecimal.ZERO;

    @Column(name = "our_pending_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal ourPendingAmount = BigDecimal.ZERO;

    @Column(name = "site_pending_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal sitePendingAmount = BigDecimal.ZERO;

    @Column(nullable = false, length = 25)
    private String status = "PENDING";

    @Column(name = "settled_from_pending")
    private Boolean settledFromPending = false;

    @Column(name = "settled_at")
    private LocalDateTime settledAt;

    @Column(length = 255)
    private String notes;

    @Column(name = "created_at")
    private LocalDateTime createdAt = LocalDateTime.now();
    
    @Column(name = "interest_amount", precision = 15, scale = 2)
    private BigDecimal interestAmount = BigDecimal.ZERO;

    @Column(name = "repaid_amount", precision = 15, scale = 2)
    private BigDecimal repaidAmount = BigDecimal.ZERO;

    @Column(name = "interest_pct", precision = 5, scale = 2)
    private BigDecimal interestPct = BigDecimal.ZERO;

    public BigDecimal getInterestAmount() { return interestAmount; }
    public void setInterestAmount(BigDecimal interestAmount) { this.interestAmount = interestAmount != null ? interestAmount : BigDecimal.ZERO; }

    public BigDecimal getRepaidAmount() { return repaidAmount; }
    public void setRepaidAmount(BigDecimal repaidAmount) { this.repaidAmount = repaidAmount != null ? repaidAmount : BigDecimal.ZERO; }

    public BigDecimal getInterestPct() { return interestPct; }
    public void setInterestPct(BigDecimal interestPct) { this.interestPct = interestPct != null ? interestPct : BigDecimal.ZERO; }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public LocalDate getTxnDate() { return txnDate; }
    public void setTxnDate(LocalDate txnDate) { this.txnDate = txnDate; }

    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }

    public BigDecimal getAmountSwiped() { return amountSwiped; }
    public void setAmountSwiped(BigDecimal amountSwiped) { this.amountSwiped = amountSwiped; }

    public Site getSite() { return site; }
    public void setSite(Site site) { this.site = site; }

    public String getCardType() { return cardType; }
    public void setCardType(String cardType) { this.cardType = cardType; }

    public BigDecimal getSiteChargePct() { return siteChargePct; }
    public void setSiteChargePct(BigDecimal siteChargePct) { this.siteChargePct = siteChargePct; }

    public BigDecimal getMySidePct() { return mySidePct; }
    public void setMySidePct(BigDecimal mySidePct) { this.mySidePct = mySidePct; }

    public BigDecimal getTransferCharge() { return transferCharge; }
    public void setTransferCharge(BigDecimal transferCharge) { this.transferCharge = transferCharge; }

    public BigDecimal getSiteGiven() { return siteGiven; }
    public void setSiteGiven(BigDecimal siteGiven) { this.siteGiven = siteGiven; }

    public BigDecimal getMySideAmount() { return mySideAmount; }
    public void setMySideAmount(BigDecimal mySideAmount) { this.mySideAmount = mySideAmount; }

    public BigDecimal getCustomerSent() { return customerSent; }
    public void setCustomerSent(BigDecimal customerSent) { this.customerSent = customerSent; }

    public BigDecimal getBenefitProfit() { return benefitProfit; }
    public void setBenefitProfit(BigDecimal benefitProfit) { this.benefitProfit = benefitProfit; }

    public String getScenarioType() { return scenarioType; }
    public void setScenarioType(String scenarioType) { this.scenarioType = scenarioType; }

    public BigDecimal getClientPendingAmount() { return clientPendingAmount; }
    public void setClientPendingAmount(BigDecimal clientPendingAmount) { this.clientPendingAmount = clientPendingAmount; }

    public BigDecimal getOurPendingAmount() { return ourPendingAmount; }
    public void setOurPendingAmount(BigDecimal ourPendingAmount) { this.ourPendingAmount = ourPendingAmount; }

    public BigDecimal getSitePendingAmount() { return sitePendingAmount; }
    public void setSitePendingAmount(BigDecimal sitePendingAmount) { this.sitePendingAmount = sitePendingAmount; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Boolean getSettledFromPending() { return settledFromPending; }
    public void setSettledFromPending(Boolean settledFromPending) { this.settledFromPending = settledFromPending; }

    public LocalDateTime getSettledAt() { return settledAt; }
    public void setSettledAt(LocalDateTime settledAt) { this.settledAt = settledAt; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
