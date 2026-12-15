export class CreateDeviceDto {
  name: string; // «Электрофорез №1»
  code: string; // «ЭФ-001», уникальный
  roomId?: number | null;
  isSimulated?: boolean;
}
