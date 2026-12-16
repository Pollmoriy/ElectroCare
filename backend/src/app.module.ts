import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PatientsModule } from './patients/patients.module.js';
import { DevicesModule } from './devices/devices.module.js';
import { ScheduleModule } from './schedule/schedule.module.js';
import { CoursesModule } from './courses/courses.module.js';
import { SessionsModule } from './sessions/sessions.module.js';
import { UsersModule } from './users/users.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { SettingsModule } from './settings/settings.module.js';

@Module({
  imports: [
    PatientsModule,
    DevicesModule,
    ScheduleModule,
    CoursesModule,
    SessionsModule,
    UsersModule,
    NotificationsModule,
    SettingsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
