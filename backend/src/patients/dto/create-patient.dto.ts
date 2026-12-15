import { CreateCourseDto } from './course.dto.js';

export class CreatePatientDto {
  lastName: string;
  firstName: string;
  middleName?: string | null;
  birthDate: string; // «1985-05-12»
  /** Если указать — курс создаётся сразу вместе с пациентом. */
  course?: CreateCourseDto | null;
}
