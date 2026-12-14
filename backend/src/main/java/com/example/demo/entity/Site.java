package com.example.demo.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.math.BigDecimal;

@Entity
@Table(name = "sites", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"user_id", "site_code"})
})
public class Site {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonIgnore
    private User user;

    @Column(name = "site_code", nullable = false, length = 20)
    private String siteCode;

    @Column(name = "site_name", length = 100)
    private String siteName;

    @Column(name = "visa_charge_pct", precision = 5, scale = 2)
    private BigDecimal visaChargePct;

    @Column(name = "master_charge_pct", precision = 5, scale = 2)
    private BigDecimal masterChargePct;

    @Column(name = "rupay_charge_pct", precision = 5, scale = 2)
    private BigDecimal rupayChargePct;

    @Column(name = "amex_charge_pct", precision = 5, scale = 2)
    private BigDecimal amexChargePct;

    @Column(name = "default_transfer_charge", precision = 10, scale = 2)
    private BigDecimal defaultTransferCharge;

    @Column(name = "is_active")
    private Boolean isActive = true;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public String getSiteCode() { return siteCode; }
    public void setSiteCode(String siteCode) { this.siteCode = siteCode; }

    public String getSiteName() { return siteName; }
    public void setSiteName(String siteName) { this.siteName = siteName; }

    public BigDecimal getVisaChargePct() { return visaChargePct; }
    public void setVisaChargePct(BigDecimal visaChargePct) { this.visaChargePct = visaChargePct; }

    public BigDecimal getMasterChargePct() { return masterChargePct; }
    public void setMasterChargePct(BigDecimal masterChargePct) { this.masterChargePct = masterChargePct; }

    public BigDecimal getRupayChargePct() { return rupayChargePct; }
    public void setRupayChargePct(BigDecimal rupayChargePct) { this.rupayChargePct = rupayChargePct; }

    public BigDecimal getAmexChargePct() { return amexChargePct; }
    public void setAmexChargePct(BigDecimal amexChargePct) { this.amexChargePct = amexChargePct; }

    public BigDecimal getDefaultTransferCharge() { return defaultTransferCharge; }
    public void setDefaultTransferCharge(BigDecimal defaultTransferCharge) { this.defaultTransferCharge = defaultTransferCharge; }

    public Boolean getIsActive() { return isActive; }
    public void setIsActive(Boolean isActive) { this.isActive = isActive; }
}
