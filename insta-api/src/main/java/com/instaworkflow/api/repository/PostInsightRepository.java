package com.instaworkflow.api.repository;

import com.instaworkflow.api.entity.PostInsight;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface PostInsightRepository extends JpaRepository<PostInsight, UUID> {
    List<PostInsight> findByJobId(UUID jobId);

    List<PostInsight> findByInstagramAccountId(UUID instagramAccountId);

    List<PostInsight> findByThreadsAccountId(UUID threadsAccountId);
}
