package com.example.demo.repository;

import com.example.demo.entity.DailySiteBalance;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface DailySiteBalanceRepository extends JpaRepository<DailySiteBalance, Long> {
    List<DailySiteBalance> findByUserIdAndLedgerDate(Long userId, LocalDate ledgerDate);
    Optional<DailySiteBalance> findByUserIdAndLedgerDateAndSiteId(Long userId, LocalDate ledgerDate, Long siteId);
    Optional<DailySiteBalance> findTopByUserIdAndSiteIdAndLedgerDateBeforeOrderByLedgerDateDesc(Long userId, Long siteId, LocalDate date);
}
