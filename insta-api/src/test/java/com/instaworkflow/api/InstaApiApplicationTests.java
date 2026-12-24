package com.instaworkflow.api;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@SpringBootTest
@Import(TestSecurityConfig.class)
class InstaApiApplicationTests {

	@Test
	void contextLoads() {
	}

}
