export const uuid = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const STUDIO_ORGS = [
  { id: uuid('a0000001', 1), key: 'meridian', name: 'Meridian Architecture Studio', folder: 'Meridian_Architecture' },
  { id: uuid('a0000002', 2), key: 'form_material', name: 'Form & Material Interiors', folder: 'Form_and_Material' },
  { id: uuid('a0000003', 3), key: 'urban_field', name: 'Urban Field Design', folder: 'Urban_Field_Design' }
] as const;

export const STUDIO_PROJECT_NAMES = [
  'Courtyard House',
  'The Brick Residence',
  'Lakeview Apartments',
  'Riverfront Cultural Centre',
  'Urban Grove Office',
  'Hillside Retreat',
  'Heritage House Restoration',
  'Greenfield School',
  'Community Learning Centre',
  'Botanical Landscape Park',
  'Contemporary Dental Clinic',
  'Coastal Weekend House',
  'Civic Library Extension',
  'Timber Pavilion Competition',
  'Harbour Mixed-Use Tower',
  'Boutique Hotel Interiors',
  'Material Research Studio',
  'Artisan Bakery Flagship',
  'Atrium Penthouse Fitout',
  'Acoustic Gallery Suite',
  'Monolith Showroom',
  'Urban Transit Pavilion',
  'Riverwalk Public Plaza',
  'Civic Greenway Masterplan',
  'Coastal Promenade Study'
];

/** Which studio a Project belongs to, by its place in the list. */
export const projectStudio = (index: number): 0 | 1 | 2 => (index < 15 ? 0 : index < 21 ? 1 : 2);
