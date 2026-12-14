/**
 * Raycastable area definitions (Requirement 2)
 * Maps GLB node names to the 6 specified campus areas.
 */
export const AREAS = [
  {
    id: 'building_84',
    code: '2.1',
    name: 'ตึก 84 วิศวกรรมศาสตร์',
    subtitle: 'Building 84 · Faculty of Engineering',
    description: 'อาคารเรียนและปฏิบัติการหลัก คณะวิศวกรรมศาสตร์ พร้อมทางลาดและทางเชื่อมชั้นบน',
    color: '#38bdf8',
    cameraOffset: [16, 13, 22],
  },
  {
    id: 'building_85',
    code: '2.2',
    name: 'ตึก 85 วิศวกรรมศาสตร์',
    subtitle: 'Building 85 · Faculty of Engineering',
    description: 'อาคาร 85 คณะวิศวกรรมศาสตร์ เชื่อมต่อกับตึก 84 ด้วยสะพานทางเชื่อม',
    color: '#a78bfa',
    cameraOffset: [-12, 13, 22],
  },
  {
    id: 'uncle_shop',
    code: '2.3',
    name: 'ร้านลุง',
    subtitle: 'Uncle’s Shop',
    description: 'ร้านค้าและเครื่องดื่มบริเวณด้านข้างอาคาร ให้บริการนักศึกษาและบุคลากร',
    color: '#f87171',
    cameraOffset: [8, 6, 12],
  },
  {
    id: 'parking_lot',
    code: '2.4',
    name: 'ลานจอดรถ',
    subtitle: 'Parking Lot',
    description: 'พื้นที่จอดรถยนต์บริเวณด้านหน้าตึก 84 รองรับรถยนต์และทางสัญจรหลัก',
    color: '#fbbf24',
    cameraOffset: [10, 9, 16],
  },
  {
    id: 'ev_station',
    code: '2.5',
    name: 'สถานีชาร์จรถไฟฟ้า',
    subtitle: 'EV Charging Station',
    description: 'จุดบริการชาร์จรถยนต์ไฟฟ้าพร้อมหลังคาคลุมและตู้ชาร์จ',
    color: '#34d399',
    cameraOffset: [10, 7, 13],
  },
  {
    id: 'chill_area_85',
    code: '2.6',
    name: 'พื้นที่นั่งหน้าตึก 85',
    subtitle: 'Seating & Chill Area (Front of B85)',
    description: 'พื้นที่พักผ่อน ซุ้มระแนง ม้านั่ง โต๊ะหินอ่อน และสนามหญ้าหน้าตึก 85',
    color: '#fb923c',
    cameraOffset: [-8, 8, 15],
  },
];

export const AREA_MAP = Object.fromEntries(AREAS.map((a) => [a.id, a]));

/**
 * Classify a GLB mesh/node name into one of the 6 raycastable area IDs.
 * Returns null if the object does not belong to any area (none expected in this GLB).
 */
export function classifyNodeToArea(name = '') {
  if (!name) return null;

  // 2.2 Building 85
  if (/^B85_/i.test(name)) return 'building_85';

  // 2.3 Uncle's Shop (ร้านลุง)
  if (/^Shop_/i.test(name)) return 'uncle_shop';

  // 2.5 EV Charging Station (สถานีชาร์จรถไฟฟ้า)
  if (/^EV_/i.test(name)) return 'ev_station';

  // 2.6 Seating / Chill Area in front of B85 (พื้นที่นั่งหน้าตึก 85)
  if (/^Chill_/i.test(name)) return 'chill_area_85';

  // 2.4 Parking Lot (ลานจอดรถ + รถยนต์ที่จอดอยู่)
  if (/^(Parking_|Car_)/i.test(name)) return 'parking_lot';

  // 2.1 Building 84 (ตึก 84 วิศวกรรมศาสตร์)
  if (
    /^(B84_|Base_Plinth|Bridge_|Core_Floor|Corridor_|Floor3_|Front_|FrontBlock_|FrontLeft_|Left_|LinkBridge_|RaisedFloor_|Ramp_|Rear|Right_|Roof|Sign_)/i.test(
      name
    )
  ) {
    return 'building_84';
  }

  return null;
}
