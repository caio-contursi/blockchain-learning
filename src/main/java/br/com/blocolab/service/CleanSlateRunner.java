package br.com.blocolab.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * One-shot command: start the app with the clean-slate profile and --confirm.
 * Without --confirm it deletes nothing and exits with status 2. See scripts/clean-slate.sh.
 */
@Component
@Profile("clean-slate")
class CleanSlateRunner implements ApplicationRunner {
    private static final Logger LOG = LoggerFactory.getLogger(CleanSlateRunner.class);

    private final CleanSlateService cleanSlate;
    private final AdminAccess admin;
    private final ApplicationContext context;

    CleanSlateRunner(CleanSlateService cleanSlate, AdminAccess admin, ApplicationContext context) {
        this.cleanSlate = cleanSlate;
        this.admin = admin;
        this.context = context;
    }

    @Override
    public void run(ApplicationArguments args) {
        int status = 0;
        if (!args.containsOption("confirm") && !args.getNonOptionArgs().contains("--confirm")) {
            LOG.error("Refusing to run: pass --confirm to delete every account except the admins, with their progress and activity.");
            status = 2;
        } else {
            var result = cleanSlate.run();
            LOG.info("Clean slate done: {} accounts, {} sessions and {} activity rows removed. Kept admins: {}. Question bank untouched.",
                    result.accountsRemoved(), result.sessionsRemoved(), result.activityRowsRemoved(), admin.nicknames());
        }
        int exitCode = status;
        System.exit(SpringApplication.exit(context, () -> exitCode));
    }
}
