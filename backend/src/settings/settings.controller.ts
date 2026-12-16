import { Body, Controller, Get, Patch, Post, Put } from '@nestjs/common';
import { SettingsService } from './settings.service.js';
import { UpdateLimitsDto, UpdateSettingsDto } from './dto/update-settings.dto.js';

// Адреса: /api/settings/...
@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  /** Личные настройки: уведомления, язык, формат времени, интервал расписания. */
  @Patch()
  update(@Body() dto: UpdateSettingsDto) {
    return this.settings.update(dto);
  }

  /** Пределы тока и таймера для аппаратов. */
  @Put('limits')
  saveLimits(@Body() dto: UpdateLimitsDto) {
    return this.settings.saveLimits(dto);
  }

  @Post('backup')
  backup() {
    return this.settings.createBackup();
  }
}
