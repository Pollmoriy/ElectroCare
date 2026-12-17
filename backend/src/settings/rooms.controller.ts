import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { RoomsService } from './rooms.service.js';

// Адреса: /api/settings/rooms/...
@Controller('settings/rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  list() {
    return this.rooms.list();
  }

  @Post()
  create(@Body() body: { name?: unknown }) {
    return this.rooms.create(body?.name);
  }

  @Patch(':id')
  rename(@Param('id', ParseIntPipe) id: number, @Body() body: { name?: unknown }) {
    return this.rooms.rename(id, body?.name);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.rooms.remove(id);
  }
}
