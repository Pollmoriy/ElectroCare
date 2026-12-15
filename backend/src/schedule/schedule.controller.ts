import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ScheduleService } from './schedule.service.js';
import { CreateScheduleDto } from './dto/create-schedule.dto.js';
import { UpdateScheduleDto } from './dto/update-schedule.dto.js';

// Адреса: /api/schedule/...
@Controller('schedule')
export class ScheduleController {
  constructor(private readonly schedule: ScheduleService) {}

  /** Записи за период: /api/schedule?from=...&to=... (даты в ISO) */
  @Get()
  list(@Query('from') from?: string, @Query('to') to?: string) {
    return this.schedule.list(from, to);
  }

  // Статический адрес — раньше «:id»
  /** Данные для окна записи: пациенты с активным курсом, кабинеты, аппараты. */
  @Get('options')
  options() {
    return this.schedule.options();
  }

  @Post()
  create(@Body() dto: CreateScheduleDto) {
    return this.schedule.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateScheduleDto) {
    return this.schedule.update(id, dto);
  }

  @Post(':id/cancel')
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.schedule.cancel(id);
  }
}
