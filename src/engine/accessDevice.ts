/**
 * Classify a scene access device from the hotspot the player actually inspects.
 * Wording must follow that device, not whether a rolled record-unit title contains 「鎖」.
 */
export type AccessDeviceKind = 'digital_lock' | 'card_reader' | 'access_device';

const LOCK_DEVICE_RE = /數字密碼|密碼鎖|電子鎖|門鎖|感應鎖|智慧門鎖|房卡鎖/;
const CARD_READER_RE = /讀卡|門禁機|打卡|閘機|簽到/;

export function classifyAccessDevice(label: string, observation = ''): AccessDeviceKind {
  const name = label.trim();
  const detail = observation.trim();

  if (CARD_READER_RE.test(name) && !LOCK_DEVICE_RE.test(name)) return 'card_reader';
  if (LOCK_DEVICE_RE.test(name)) return 'digital_lock';
  if (CARD_READER_RE.test(detail) && !LOCK_DEVICE_RE.test(detail)) return 'card_reader';
  if (LOCK_DEVICE_RE.test(detail) && !CARD_READER_RE.test(name)) return 'digital_lock';
  return 'access_device';
}

export function isDigitalLockDevice(label: string, observation = ''): boolean {
  return classifyAccessDevice(label, observation) === 'digital_lock';
}
