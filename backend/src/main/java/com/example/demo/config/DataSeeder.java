package com.example.demo.config;

import com.example.demo.entity.CardType;
import com.example.demo.entity.Site;
import com.example.demo.entity.User;
import com.example.demo.repository.CardTypeRepository;
import com.example.demo.repository.SiteRepository;
import com.example.demo.repository.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

@Component
public class DataSeeder implements CommandLineRunner {

    private final UserRepository userRepo;
    private final SiteRepository siteRepo;
    private final CardTypeRepository cardTypeRepo;
    private final PasswordEncoder encoder;

    public DataSeeder(
            UserRepository userRepo,
            SiteRepository siteRepo,
            CardTypeRepository cardTypeRepo,
            PasswordEncoder encoder) {
        this.userRepo = userRepo;
        this.siteRepo = siteRepo;
        this.cardTypeRepo = cardTypeRepo;
        this.encoder = encoder;
    }

    @Override
    public void run(String... args) {
        User admin = userRepo.findByUsername("admin").orElseGet(() -> {
            User u = new User();
            u.setUsername("admin");
            u.setFullName("Administrator");
            return u;
        });

        boolean changed = false;
        if (admin.getPasswordHash() == null || !admin.getPasswordHash().startsWith("$2a$")) {
            admin.setPasswordHash(encoder.encode("admin123"));
            changed = true;
        }
        if (admin.getActionPasswordHash() == null || !admin.getActionPasswordHash().startsWith("$2a$")) {
            admin.setActionPasswordHash(encoder.encode("rkfinance@99"));
            changed = true;
        }
        if (admin.getId() == null || changed) {
            admin = userRepo.save(admin);
        }

        if (cardTypeRepo.findByUserIdAndIsActiveTrue(admin.getId()).isEmpty()) {
            for (String cardName : List.of("VISA", "RUPAY", "MASTERCARD")) {
                CardType ct = new CardType();
                ct.setUser(admin);
                ct.setCardName(cardName);
                ct.setIsActive(true);
                cardTypeRepo.save(ct);
            }
        }

        if (siteRepo.findByUserIdAndIsActiveTrue(admin.getId()).isEmpty()) {
            Site fi = new Site();
            fi.setUser(admin);
            fi.setSiteCode("FI");
            fi.setSiteName("FI Gateway");
            fi.setVisaChargePct(new BigDecimal("1.55"));
            fi.setMasterChargePct(new BigDecimal("1.55"));
            fi.setRupayChargePct(new BigDecimal("0.72"));
            fi.setDefaultTransferCharge(new BigDecimal("25.00"));
            fi.setIsActive(true);
            siteRepo.save(fi);

            Site pw = new Site();
            pw.setUser(admin);
            pw.setSiteCode("PW SCANR");
            pw.setSiteName("PW Scanner");
            pw.setVisaChargePct(new BigDecimal("1.50"));
            pw.setMasterChargePct(new BigDecimal("1.50"));
            pw.setRupayChargePct(new BigDecimal("0.72"));
            pw.setDefaultTransferCharge(new BigDecimal("20.00"));
            pw.setIsActive(true);
            siteRepo.save(pw);
        }
    }
}
