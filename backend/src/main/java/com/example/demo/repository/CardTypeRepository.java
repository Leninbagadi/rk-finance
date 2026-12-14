package com.example.demo.repository;

import com.example.demo.entity.CardType;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface CardTypeRepository extends JpaRepository<CardType, Long> {
    List<CardType> findByUserIdAndIsActiveTrue(Long userId);
    Optional<CardType> findByIdAndUserId(Long id, Long userId);
}
