/**
 * Demo camera scenes. Photos come from the team repository's licensed landmark dataset
 * (ai/vision/data/SOURCES.csv, Wikimedia Commons). Attribution is shown in the UI.
 */
const base = import.meta.env.BASE_URL || './';
export const DEMO_PHOTOS = [
  { id: 'quba', landmarkId: 'quba_mosque', src: `${base}demo/quba.jpg`, author: 'Diego Delso', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Mezquita_de_Quba,_Medina,_Arabia_Saudita,_2025-05-22,_DD_16-18_HDR.jpg' },
  { id: 'nabawi', landmarkId: 'masjid_nabawi', src: `${base}demo/nabawi.jpg`, author: 'Meshari Alawfi', license: 'CC BY 4.0', url: 'https://commons.wikimedia.org/wiki/File:Al-Masjid_an_Nabawi.jpg' },
  { id: 'uhud', landmarkId: 'mount_uhud', src: `${base}demo/uhud.jpg`, author: 'Adilakv', license: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Mount_uhud.jpg' },
];
export const photoById = (id) => DEMO_PHOTOS.find((p) => p.id === id);
