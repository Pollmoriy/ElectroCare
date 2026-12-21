/** Нажатие кнопки на пульте. */
export class CommandDto {
  command: string; // START, TIME, RANGE, PLUS, MINUS, STOP, SET_CURRENT, PATIENT_CONNECT, PATIENT_DISCONNECT
  fast?: boolean; // кнопка «+» / «−» удерживается дольше 2 секунд
  targetMa?: number; // для SET_CURRENT: какой ток нужен
}
