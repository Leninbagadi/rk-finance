package com.example.demo.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "daily_site_balances", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"user_id", "ledger_date", "site_id"})
})
public class DailySiteBalance {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ledger_date", nullable = false)
    private LocalDate ledgerDate;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonIgnore
    private User user;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "site_id", nullable = false)
    private Site site;

    @Column(name = "opening_balance", nullable = false, precision = 15, scale = 2)
    private BigDecimal openingBalance = BigDecimal.ZERO;

    @Column(name = "blocked_hold_amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal blockedHoldAmount = BigDecimal.ZERO;

    @Column(name = "closing_balance", nullable = false, precision = 15, scale = 2)
    private BigDecimal closingBalance = BigDecimal.ZERO;

    @Column(name = "is_day_closed")
    private Boolean isDayClosed = false;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public LocalDate getLedgerDate() { return ledgerDate; }
    public void setLedgerDate(LocalDate ledgerDate) { this.ledgerDate = ledgerDate; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public Site getSite() { return site; }
    public void setSite(Site site) { this.site = site; }

    public BigDecimal getOpeningBalance() { return openingBalance; }
    public void setOpeningBalance(BigDecimal openingBalance) { this.openingBalance = openingBalance; }

    public BigDecimal getBlockedHoldAmount() { return blockedHoldAmount; }
    public void setBlockedHoldAmount(BigDecimal blockedHoldAmount) { this.blockedHoldAmount = blockedHoldAmount; }

    public BigDecimal getClosingBalance() { return closingBalance; }
    public void setClosingBalance(BigDecimal closingBalance) { this.closingBalance = closingBalance; }

    public Boolean getIsDayClosed() { return isDayClosed; }
    public void setIsDayClosed(Boolean isDayClosed) { this.isDayClosed = isDayClosed; }
}
