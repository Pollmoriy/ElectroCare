/** Назначение курса пациенту. Параметры по умолчанию — как на макете (5 мА, 15–30 Гц, 15 мин). */
export class CreateCourseDto {
  name?: string; // по умолчанию «Электрофорез»
  totalProcedures: number;
  currentMa?: number;
  freqMinHz?: number;
  freqMaxHz?: number;
  durationMin?: number;
}

export class UpdateCourseDto {
  name?: string;
  totalProcedures?: number;
  currentMa?: number;
  freqMinHz?: number;
  freqMaxHz?: number;
  durationMin?: number;
  /** Единственный статус, который можно задать вручную — «досрочно прекратить курс». */
  status?: 'CANCELED';
}
