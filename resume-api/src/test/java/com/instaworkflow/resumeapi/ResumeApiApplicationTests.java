package com.instaworkflow.resumeapi;

import com.instaworkflow.resumeapi.repository.GenerationJobRepository;
import com.instaworkflow.resumeapi.repository.ResumeDataRepository;
import com.instaworkflow.resumeapi.repository.ResumeVersionRepository;
import com.instaworkflow.resumeapi.repository.TenantRepository;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.aot.DisabledInAotMode;

@SpringBootTest
@DisabledInAotMode
@org.springframework.boot.autoconfigure.EnableAutoConfiguration(exclude = {
    org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration.class,
    org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration.class
})
class ResumeApiApplicationTests {

    @MockBean
    private TenantRepository tenantRepository;

    @MockBean
    private ResumeDataRepository resumeDataRepository;

    @MockBean
    private ResumeVersionRepository resumeVersionRepository;

    @MockBean
    private GenerationJobRepository generationJobRepository;

    @Test
    void contextLoads() {
    }
}
