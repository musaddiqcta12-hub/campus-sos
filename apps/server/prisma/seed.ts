import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const BUILDINGS = [
  { code: 'ENG', name: 'Engineering Block', floors: 3, lat: 12.9721, lng: 77.5949 },
  { code: 'SCI', name: 'Science Complex', floors: 3, lat: 12.9735, lng: 77.5965 },
  { code: 'LIB', name: 'Library & Student Center', floors: 2, lat: 12.9705, lng: 77.5931 },
];

const WINGS = ['West Wing', 'East Wing', 'North Lab', 'South Lab'];
const OFFSETS = [
  { x: -0.00016, y: -0.00022 },
  { x: -0.00016, y: 0.00022 },
  { x: 0.00016, y: -0.00022 },
  { x: 0.00016, y: 0.00022 },
];
const MAP_POS = [
  { x: 0.26, y: 0.28 },
  { x: 0.74, y: 0.28 },
  { x: 0.26, y: 0.74 },
  { x: 0.74, y: 0.74 },
];

const VOLUNTEER_NAMES = [
  'Aarav Sharma', 'Diya Patel', 'Kabir Rao', 'Ananya Iyer', 'Rohan Mehta',
  'Ishita Nair', 'Vivaan Gupta', 'Meera Krishnan', 'Arjun Reddy', 'Sara Khan',
  'Aditya Verma', 'Nisha Pillai', 'Kunal Joshi', 'Priya Desai', 'Rahul Shetty',
  'Sneha Kulkarni', 'Vikram Singh', 'Tanvi Bhat', 'Dev Malhotra', 'Riya Menon',
];

const KITS = [
  { code: 'KIT-ENG-01', label: 'Main Lobby Cabinet', zone: 'ENG-F1-Z1', contents: ['Bandages', 'Gauze', 'Antiseptic', 'Gloves', 'Scissors'] },
  { code: 'KIT-ENG-02', label: 'West Corridor Cabinet', zone: 'ENG-F2-Z2', contents: ['CPR mask', 'Bandages', 'Burn gel', 'Gloves'] },
  { code: 'KIT-ENG-03', label: 'East Stair Landing', zone: 'ENG-F3-Z3', contents: ['Splint', 'Bandages', 'Ice pack', 'Gloves'] },
  { code: 'KIT-ENG-04', label: 'Security Desk', zone: 'ENG-F1-Z4', contents: ['AED pads', 'Trauma dressing', 'Gloves', 'Torch'] },
  { code: 'KIT-SCI-01', label: 'Atrium Response Point', zone: 'SCI-F1-Z1', contents: ['Burn kit', 'Eye wash', 'Bandages', 'Gloves'] },
  { code: 'KIT-SCI-02', label: 'Chemistry Lab Point', zone: 'SCI-F2-Z2', contents: ['Chemical burn kit', 'Eye wash', 'Gloves', 'Mask'] },
  { code: 'KIT-SCI-03', label: 'North Stair Point', zone: 'SCI-F3-Z4', contents: ['Bandages', 'Splint', 'Ice pack'] },
  { code: 'KIT-LIB-01', label: 'Front Desk Kit', zone: 'LIB-F1-Z1', contents: ['Bandages', 'Gloves', 'Antiseptic', 'CPR mask'] },
  { code: 'KIT-LIB-02', label: 'Reading Hall Kit', zone: 'LIB-F2-Z3', contents: ['Bandages', 'Gloves', 'Ice pack'] },
  { code: 'KIT-LIB-03', label: 'Archive Corridor Kit', zone: 'LIB-F1-Z2', contents: ['Bandages', 'Scissors', 'Gloves'] },
];

async function main() {
  console.log('Resetting demo incident data...');
  await prisma.pushSubscription.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.smsOutbox.deleteMany();
  await prisma.incidentAssignment.deleteMany();
  await prisma.incidentAccess.deleteMany();
  await prisma.incident.deleteMany();
  await prisma.reporterStat.deleteMany();

  // Remove obsolete campus layouts instead of only upserting over them.
  await prisma.kit.deleteMany();
  await prisma.zone.deleteMany();
  await prisma.building.deleteMany();

  const buildings: Record<string, any> = {};
  const zones: any[] = [];

  for (const b of BUILDINGS) {
    const building = await prisma.building.upsert({
      where: { code: b.code },
      update: { name: b.name, floors: b.floors, lat: b.lat, lng: b.lng },
      create: b,
    });
    buildings[b.code] = building;

    for (let floor = 1; floor <= b.floors; floor++) {
      for (let i = 0; i < 4; i++) {
        const code = `${b.code}-F${floor}-Z${i + 1}`;
        const offset = OFFSETS[i];
        const zone = await prisma.zone.upsert({
          where: { code },
          update: {
            name: `${floor}${floor === 1 ? 'st' : floor === 2 ? 'nd' : 'rd'} Floor · ${WINGS[i]}`,
            buildingId: building.id,
            floor,
            lat: b.lat + offset.x,
            lng: b.lng + offset.y,
            mapX: MAP_POS[i].x,
            mapY: MAP_POS[i].y,
          },
          create: {
            code,
            name: `${floor}${floor === 1 ? 'st' : floor === 2 ? 'nd' : 'rd'} Floor · ${WINGS[i]}`,
            buildingId: building.id,
            floor,
            lat: b.lat + offset.x,
            lng: b.lng + offset.y,
            mapX: MAP_POS[i].x,
            mapY: MAP_POS[i].y,
          },
        });
        zones.push(zone);
      }
    }
  }

  for (const k of KITS) {
    const zone = zones.find((z) => z.code === k.zone);
    if (!zone) continue;
    await prisma.kit.upsert({
      where: { code: k.code },
      update: {
        label: k.label,
        buildingId: zone.buildingId,
        zoneId: zone.id,
        floor: zone.floor,
        lat: zone.lat,
        lng: zone.lng,
        mapX: zone.mapX,
        mapY: zone.mapY,
        contents: JSON.stringify(k.contents),
        status: 'OK',
        lastCheckedAt: new Date(),
      },
      create: {
        code: k.code,
        label: k.label,
        buildingId: zone.buildingId,
        zoneId: zone.id,
        floor: zone.floor,
        lat: zone.lat,
        lng: zone.lng,
        mapX: zone.mapX,
        mapY: zone.mapY,
        contents: JSON.stringify(k.contents),
        status: 'OK',
        lastCheckedAt: new Date(),
      },
    });
  }

  const volunteerHash = await bcrypt.hash('Volunteer@123', 10);
  const securityHash = await bcrypt.hash('Security@123', 10);
  const adminHash = await bcrypt.hash('Admin@123', 10);

  const engF2 = zones.filter((z) => z.code.startsWith('ENG-F2'));
  const nonEng = zones.filter((z) => !z.code.startsWith('ENG'));
  const languages = ['en', 'en,hi', 'en,kn', 'en,hi,kn'];

  for (let i = 0; i < VOLUNTEER_NAMES.length; i++) {
    const zone = i < 3 ? engF2[i] : nonEng[(i * 3) % nonEng.length];
    const training = i % 5 === 0 ? 'CPR' : i % 3 === 0 ? 'FIRST_AID' : 'BASIC';
    const available = i < 14;
    await prisma.user.upsert({
      where: { email: `volunteer${i + 1}@campus.edu` },
      update: {
        name: VOLUNTEER_NAMES[i],
        passwordHash: volunteerHash,
        role: 'VOLUNTEER',
        languages: languages[i % languages.length],
        training,
        isAvailable: available,
        lastLat: zone.lat + (i % 3) * 0.00002,
        lastLng: zone.lng + (i % 2) * 0.00002,
        lastFloor: zone.floor,
        lastZoneId: zone.id,
        lastLocationAt: new Date(),
      },
      create: {
        name: VOLUNTEER_NAMES[i],
        email: `volunteer${i + 1}@campus.edu`,
        phone: `+9198000${String(10000 + i).slice(-5)}`,
        passwordHash: volunteerHash,
        role: 'VOLUNTEER',
        languages: languages[i % languages.length],
        training,
        isAvailable: available,
        lastLat: zone.lat + (i % 3) * 0.00002,
        lastLng: zone.lng + (i % 2) * 0.00002,
        lastFloor: zone.floor,
        lastZoneId: zone.id,
        lastLocationAt: new Date(),
      },
    });
  }

  for (let i = 0; i < 3; i++) {
    const zone = zones[i + 4];
    await prisma.user.upsert({
      where: { email: `security${i + 1}@campus.edu` },
      update: {
        name: ['Ravi Kumar', 'Sunita Das', 'Imran Ali'][i],
        passwordHash: securityHash,
        role: 'SECURITY',
        training: 'CPR',
        languages: 'en,hi',
        isAvailable: false,
        lastLat: zone.lat,
        lastLng: zone.lng,
        lastFloor: zone.floor,
        lastZoneId: zone.id,
        lastLocationAt: new Date(),
      },
      create: {
        name: ['Ravi Kumar', 'Sunita Das', 'Imran Ali'][i],
        email: `security${i + 1}@campus.edu`,
        phone: `+9197000${String(10000 + i).slice(-5)}`,
        passwordHash: securityHash,
        role: 'SECURITY',
        training: 'CPR',
        languages: 'en,hi',
        isAvailable: false,
        lastLat: zone.lat,
        lastLng: zone.lng,
        lastFloor: zone.floor,
        lastZoneId: zone.id,
        lastLocationAt: new Date(),
      },
    });
  }

  await prisma.user.upsert({
    where: { email: 'admin@campus.edu' },
    update: {
      name: 'Campus Admin',
      passwordHash: adminHash,
      role: 'ADMIN',
      isAvailable: false,
      languages: 'en,hi,kn',
    },
    create: {
      name: 'Campus Admin',
      email: 'admin@campus.edu',
      passwordHash: adminHash,
      role: 'ADMIN',
      isAvailable: false,
      languages: 'en,hi,kn',
    },
  });

  console.log(`Seeded ${BUILDINGS.length} buildings, ${zones.length} zones, ${KITS.length} kits, 20 volunteers, 3 security, 1 admin.`);
  console.log('Admin: admin@campus.edu / Admin@123');
  console.log('Security: security1@campus.edu / Security@123');
  console.log('Volunteers: volunteer1@campus.edu ... volunteer20@campus.edu / Volunteer@123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
