package com.example.demo.repository;

import com.example.demo.entity.Transaction;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {
    Optional<Transaction> findByIdAndUserId(Long id, Long userId);
    List<Transaction> findByUserIdAndTxnDateOrderByIdAsc(Long userId, LocalDate txnDate);
    List<Transaction> findByUserIdAndTxnDateBetweenOrderByTxnDateAscIdAsc(Long userId, LocalDate startDate, LocalDate endDate);
    List<Transaction> findByUserIdAndStatusNotOrderByTxnDateDesc(Long userId, String status);

    // Date-range queries for the overall summary KPI cards
    List<Transaction> findByUserIdAndTxnDateBetweenOrderByIdAsc(Long userId, LocalDate fromDate, LocalDate toDate);
    List<Transaction> findByUserIdAndTxnDateGreaterThanEqualOrderByIdAsc(Long userId, LocalDate fromDate);
    List<Transaction> findByUserIdAndTxnDateLessThanEqualOrderByIdAsc(Long userId, LocalDate toDate);
    List<Transaction> findByUserIdOrderByIdAsc(Long userId);
}
