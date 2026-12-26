package com.example.expensetracker.reminder;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

interface DeviceRepository extends JpaRepository<Device, Long> {

    /** The one that signed up last comes first. */
    List<Device> findByUserIdOrderByIdDesc(Long userId);

    List<Device> findByRemindedOnBefore(LocalDate day);

    boolean existsByUserIdAndPublicKey(Long userId, String publicKey);

    @Transactional
    void deleteByPublicKey(String publicKey);

    @Transactional
    void deleteByUserIdAndPublicKey(Long userId, String publicKey);

    @Transactional
    void deleteByUserIdAndPublicKeyNot(Long userId, String publicKey);

    /** Does nothing if the device was turned off in the meantime. */
    @Transactional
    @Modifying
    @Query("update Device d set d.remindedOn = :day where d.id = :id")
    void setRemindedOn(Long id, LocalDate day);
}
