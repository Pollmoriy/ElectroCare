import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { PatientsService } from './patients.service.js';
import { CreatePatientDto } from './dto/create-patient.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import { CreateCourseDto, UpdateCourseDto } from './dto/course.dto.js';

// Адреса: /api/patients/...
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  findAll() {
    return this.patients.findAll();
  }

  @Post()
  create(@Body() dto: CreatePatientDto) {
    return this.patients.create(dto);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.patients.findOne(id);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePatientDto) {
    return this.patients.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.patients.remove(id);
  }

  // ---------- курсы пациента ----------

  @Post(':id/courses')
  createCourse(@Param('id', ParseIntPipe) id: number, @Body() dto: CreateCourseDto) {
    return this.patients.createCourse(id, dto);
  }

  @Patch(':id/courses/:courseId')
  updateCourse(
    @Param('id', ParseIntPipe) id: number,
    @Param('courseId', ParseIntPipe) courseId: number,
    @Body() dto: UpdateCourseDto,
  ) {
    return this.patients.updateCourse(id, courseId, dto);
  }
}
