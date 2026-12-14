package com.example.demo.repository;

import com.example.demo.entity.Site;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface SiteRepository extends JpaRepository<Site, Long> {
    List<Site> findByUserIdAndIsActiveTrue(Long userId);
    Optional<Site> findByIdAndUserId(Long id, Long userId);
}
