import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { DevicesService } from './devices.service.js';
import { CreateDeviceDto } from './dto/create-device.dto.js';
import { UpdateDeviceDto } from './dto/update-device.dto.js';
import { AssignDto, StartSessionDto } from './dto/session-actions.dto.js';

// Адреса: /api/devices/...
@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  // Статические адреса — раньше «:id», иначе Nest примет «rooms» за id
  @Get('rooms')
  rooms() {
    return this.devices.rooms();
  }

  @Get('appointments/available')
  availableAppointments() {
    return this.devices.availableAppointments();
  }

  @Get()
  findAll() {
    return this.devices.findAll();
  }

  @Post()
  create(@Body() dto: CreateDeviceDto) {
    return this.devices.create(dto);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.devices.findOne(id);
  }

  @Get(':id/history')
  history(@Param('id', ParseIntPipe) id: number) {
    return this.devices.history(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDeviceDto) {
    return this.devices.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.devices.remove(id);
  }

  @Post(':id/connect')
  connect(@Param('id', ParseIntPipe) id: number) {
    return this.devices.connect(id);
  }

  @Post(':id/disconnect')
  disconnect(@Param('id', ParseIntPipe) id: number) {
    return this.devices.disconnect(id);
  }

  @Post(':id/assign')
  assign(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignDto) {
    return this.devices.assign(id, dto);
  }

  @Post(':id/unassign')
  unassign(@Param('id', ParseIntPipe) id: number, @Body() dto: AssignDto) {
    return this.devices.unassign(id, dto);
  }

  @Post(':id/session/start')
  start(@Param('id', ParseIntPipe) id: number, @Body() dto: StartSessionDto) {
    return this.devices.startSession(id, dto ?? {});
  }

  @Post(':id/session/pause')
  pause(@Param('id', ParseIntPipe) id: number) {
    return this.devices.pauseSession(id);
  }

  @Post(':id/session/resume')
  resume(@Param('id', ParseIntPipe) id: number) {
    return this.devices.resumeSession(id);
  }

  @Post(':id/session/stop')
  stop(@Param('id', ParseIntPipe) id: number) {
    return this.devices.stopSession(id);
  }

  @Post(':id/session/confirm')
  confirm(@Param('id', ParseIntPipe) id: number) {
    return this.devices.confirmSession(id);
  }
}
