import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { NotificationsService } from './notifications.service.js';

// Адреса: /api/notifications/...
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list() {
    return this.notifications.list();
  }

  @Delete()
  clear() {
    return this.notifications.clear();
  }

  @Post('read-all')
  readAll() {
    return this.notifications.markAllRead();
  }

  /** Общий переключатель колокольчика: { "enabled": true | false } */
  @Patch('settings')
  setEnabled(@Body() body: { enabled?: unknown }) {
    if (typeof body?.enabled !== 'boolean') throw new BadRequestException('Нужно значение enabled: true или false');
    return this.notifications.setEnabled(body.enabled);
  }

  @Patch(':id/read')
  read(@Param('id', ParseIntPipe) id: number) {
    return this.notifications.markRead(id);
  }
}
