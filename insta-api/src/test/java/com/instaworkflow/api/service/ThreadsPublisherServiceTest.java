package com.instaworkflow.api.service;

import com.instaworkflow.api.config.ThreadsProperties;
import com.instaworkflow.api.entity.Job;
import com.instaworkflow.api.entity.JobStatus;
import com.instaworkflow.api.entity.ThreadsPublishStatus;
import com.instaworkflow.api.repository.JobRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class ThreadsPublisherServiceTest {

    private ThreadsProperties baseProps(boolean dryRun) {
        ThreadsProperties props = new ThreadsProperties();
        props.setDryRun(dryRun);
        props.setPollMaxAttempts(2);
        props.setPollIntervalMs(0L);
        props.setVideoPollMaxAttempts(2);
        props.setVideoPollIntervalMs(0L);
        props.getAccount().setId("123456");
        props.getAccess().setToken("th-token-abc");
        return props;
    }

    @Test
    void rejectsStoryFormat() {
        ThreadsProperties props = baseProps(true);
        RestClient.Builder builder = RestClient.builder().baseUrl(ThreadsProperties.DEFAULT_API_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        ThreadsPublisherService service = new ThreadsPublisherService(
                props, builder.build(), null, new ThreadsCredentialResolver(null, null, null, props));

        Job job = new Job("story", JobStatus.APPROVED);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("STORY");
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/image/upload/s1.jpg"));

        assertThrows(IllegalArgumentException.class, () -> service.publish(job));
        server.verify();
    }

    @Test
    void dryRunValidatesWithoutCallingMeta() {
        ThreadsProperties props = baseProps(true);
        RestClient.Builder builder = RestClient.builder().baseUrl(ThreadsProperties.DEFAULT_API_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        ThreadsPublisherService service = new ThreadsPublisherService(
                props, builder.build(), null, new ThreadsCredentialResolver(null, null, null, props));

        Job job = new Job("carousel", JobStatus.APPROVED);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("CAROUSEL");
        job.setImageUrls(List.of(
                "https://res.cloudinary.com/demo/image/upload/1.png",
                "https://res.cloudinary.com/demo/image/upload/2.png"));
        job.setThreadsText("Clean carousel text");

        assertDoesNotThrow(() -> service.publish(job));
        server.verify();
    }

    @Test
    void liveSingleImagePersistsContainerAndMediaId() {
        ThreadsProperties props = baseProps(false);
        RestClient.Builder builder = RestClient.builder().baseUrl(ThreadsProperties.DEFAULT_API_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        JobRepository jobRepo = mock(JobRepository.class);
        when(jobRepo.save(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));

        server.expect(requestTo(containsString("/123456/threads")))
                .andExpect(requestTo(containsString("media_type=IMAGE")))
                .andRespond(withSuccess("{\"id\":\"cont_1\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/cont_1")))
                .andRespond(withSuccess("{\"status\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/123456/threads_publish")))
                .andExpect(requestTo(containsString("creation_id=cont_1")))
                .andRespond(withSuccess("{\"id\":\"media_99\"}", MediaType.APPLICATION_JSON));

        ThreadsPublisherService service = new ThreadsPublisherService(
                props, builder.build(), jobRepo, new ThreadsCredentialResolver(null, null, null, props));

        Job job = new Job("single", JobStatus.PUBLISHED);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("SINGLE_IMAGE");
        job.setImageUrls(List.of("https://res.cloudinary.com/demo/image/upload/single.jpg"));
        job.setThreadsText("Hello Threads");

        service.publish(job);

        assertEquals("cont_1", job.getThreadsContainerId());
        assertEquals("media_99", job.getThreadsMediaId());
        assertEquals(JobStatus.PUBLISHED, job.getStatus());
        verify(jobRepo, times(2)).save(job);
        server.verify();
    }

    @Test
    void retryResumesFromPersistedContainerId() {
        ThreadsProperties props = baseProps(false);
        RestClient.Builder builder = RestClient.builder().baseUrl(ThreadsProperties.DEFAULT_API_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        JobRepository jobRepo = mock(JobRepository.class);
        when(jobRepo.save(any(Job.class))).thenAnswer(inv -> inv.getArgument(0));

        server.expect(requestTo(containsString("/cont_existing")))
                .andRespond(withSuccess("{\"status\":\"FINISHED\"}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(containsString("/123456/threads_publish")))
                .andExpect(requestTo(containsString("creation_id=cont_existing")))
                .andRespond(withSuccess("{\"id\":\"media_resumed\"}", MediaType.APPLICATION_JSON));

        ThreadsPublisherService service = new ThreadsPublisherService(
                props, builder.build(), jobRepo, new ThreadsCredentialResolver(null, null, null, props));

        Job job = new Job("text", JobStatus.COMPLETED);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("THREADS_TEXT");
        job.setThreadsText("Standalone post");
        job.setThreadsContainerId("cont_existing");
        job.setThreadsStatus(ThreadsPublishStatus.PUBLISHING);

        service.publish(job);

        assertEquals("media_resumed", job.getThreadsMediaId());
        server.verify();
    }

    @Test
    void shortCircuitsWhenThreadsMediaIdAlreadyPersisted() {
        ThreadsProperties props = baseProps(false);
        RestClient.Builder builder = RestClient.builder().baseUrl(ThreadsProperties.DEFAULT_API_URL);
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        ThreadsPublisherService service = new ThreadsPublisherService(
                props, builder.build(), null, new ThreadsCredentialResolver(null, null, null, props));

        Job job = new Job("already", JobStatus.COMPLETED);
        job.setId(UUID.randomUUID());
        job.setMediaFormat("THREADS_TEXT");
        job.setThreadsText("Already live");
        job.setThreadsMediaId("media_existing");

        assertDoesNotThrow(() -> service.publish(job));
        server.verify();
    }
}
