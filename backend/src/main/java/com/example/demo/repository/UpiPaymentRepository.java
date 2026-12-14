package com.example.demo.repository;

import com.example.demo.entity.UpiPayment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface UpiPaymentRepository extends JpaRepository<UpiPayment, Long> {
    List<UpiPayment> findByUserIdAndPaymentDateOrderByIdAsc(Long userId, LocalDate paymentDate);
    List<UpiPayment> findByUserIdAndPaymentDateBetweenOrderByPaymentDateAscIdAsc(Long userId, LocalDate start, LocalDate end);
    List<UpiPayment> findByTransactionId(Long transactionId);
}
