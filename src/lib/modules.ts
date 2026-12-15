export interface Opt { value: string; label: string }
export type FieldType = 'text' | 'textarea' | 'url' | 'int' | 'number' | 'date' | 'select' | 'relation';
export interface FieldDef {
  name: string; label: string; type: FieldType; required?: boolean; options?: Opt[]; relation?: string;
  hint?: string; defaultValue?: string; min?: number;
}
export interface Transition { from: string[]; to: string; label: string; roles: string[]; needsNotes?: boolean; danger?: boolean }
export interface ModuleDef {
  slug: string; title: string; singular: string; table: string; basePath: string;
  createRoles: string[]; fields: FieldDef[]; coords?: boolean; sources?: boolean;
  statusColumn?: string; notesColumn?: string; reviewerColumn?: string; transitions?: Transition[];
  editRoles?: string[]; lockedOnEdit?: string[]; editWhen?: string[];
  /** Fields the system maintains. They are shown on the record but not asked for on the create form. */
  autoFields?: string[];
  /** Enable photo evidence. 'optional' shows the section; 'required' shows it with a visual prompt when empty. */
  photos?: 'optional' | 'required';
}

/** Map module slug → evidence_photos entity_type value */
export const PHOTO_ENTITY_TYPE: Record<string, string> = {
  events: 'planting_event',
  survival: 'survival_check',
  'mother-trees': 'mother_tree',
  'seed-collections': 'seed_collection',
  'seed-lots': 'seed_lot',
  batches: 'nursery_batch',
};

export const RELATIONS: Record<string, { table: string; select: string; label: string[]; person?: string; where?: Record<string, string[]>; positive?: string }> = {
  /** Only lots that can actually be allocated: received, in storage or part-allocated, with seed still available. */
  'seed-lots-available': { table: 'seed_lots', select: 'id, reference, species, current_quantity, unit_of_measurement', label: ['reference', 'species', 'current_quantity'], where: { status: ['received', 'in_storage', 'allocating'] }, positive: 'current_quantity' },
  /** Only approved nurseries may receive seed. */
  'nurseries-approved': { table: 'nurseries', select: 'id, reference, name', label: ['reference', 'name'], where: { approval_status: ['approved'] } },
  growers: { table: '', select: '', label: [], person: 'grower' },
  operators: { table: '', select: '', label: [], person: 'nursery_operator' },
  'mother-trees': { table: 'mother_trees', select: 'id, reference, species, county', label: ['reference', 'species', 'county'] },
  'seed-collections': { table: 'seed_collections', select: 'id, reference, collection_date, collector_name', label: ['reference', 'collector_name'] },
  'seed-lots': { table: 'seed_lots', select: 'id, reference, species, current_quantity', label: ['reference', 'species', 'current_quantity'] },
  allocations: { table: 'seed_lot_allocations', select: 'id, reference, quantity_allocated, status', label: ['reference', 'quantity_allocated', 'status'] },
  nurseries: { table: 'nurseries', select: 'id, reference, name', label: ['reference', 'name'] },
  batches: { table: 'nursery_batches', select: 'id, reference, current_stock', label: ['reference', 'current_stock'] },
  distributions: { table: 'distributions', select: 'id, reference, quantity, status', label: ['reference', 'quantity', 'status'] },
  stakeholders: { table: 'stakeholders', select: 'id, reference, name, stakeholder_type', label: ['reference', 'name'] },
  sites: { table: 'planting_sites', select: 'id, reference, name', label: ['reference', 'name'] },
  events: { table: 'planting_events', select: 'id, reference, species, quantity_planted', label: ['reference', 'species', 'quantity_planted'] },
};

const STAFF = ['admin', 'coordinator'];
const METHODS: Opt[] = [{ value: 'full_census', label: 'Full census' }, { value: 'random_sample', label: 'Sample (some trees not checked)' }, { value: 'other', label: 'Other' }];
const SPECIES = 'Dalbergia melanoxylon';

/** Kenya's 47 counties, alphabetical. Shared across all modules and public forms. */
export const KENYA_COUNTIES: Opt[] = [
  'Baringo','Bomet','Bungoma','Busia','Elgeyo-Marakwet','Embu','Garissa','Homa Bay',
  'Isiolo','Kajiado','Kakamega','Kericho','Kiambu','Kilifi','Kirinyaga','Kisii',
  'Kisumu','Kitui','Kwale','Laikipia','Lamu','Machakos','Makueni','Mandera',
  'Marsabit','Meru','Migori','Mombasa','Murang\'a','Nairobi','Nakuru','Nandi',
  'Narok','Nyamira','Nyandarua','Nyeri','Samburu','Siaya','Taita-Taveta',
  'Tana River','Tharaka-Nithi','Trans-Nzoia','Turkana','Uasin Gishu',
  'Vihiga','Wajir','West Pokot',
].map(c => ({ value: c.toLowerCase().replace(/['\s]/g, '_'), label: c }));

const COUNTY_FIELD: FieldDef = { name: 'county', label: 'County', type: 'select', options: KENYA_COUNTIES };

export const MODULES: ModuleDef[] = [
  { slug: 'mother-trees', title: 'Mother Trees', singular: 'mother tree', table: 'mother_trees', basePath: '/provenance/mother-trees', createRoles: STAFF, coords: true,
    statusColumn: 'verification_status',
    transitions: [
      { from: ['pending', 'requires_review'], to: 'verified', label: 'Mark verified', roles: STAFF },
      { from: ['pending', 'verified'], to: 'requires_review', label: 'Needs review', roles: STAFF },
    ],
    fields: [
      { name: 'species', label: 'Species', type: 'text', required: true, defaultValue: SPECIES },
      { name: 'general_location', label: 'General location', type: 'text', required: true, hint: 'A place name the public could see. Exact coordinates stay private.' },
      COUNTY_FIELD,
      { name: 'tree_condition', label: 'Condition', type: 'select', options: [
        { value: 'excellent', label: 'Excellent' }, { value: 'good', label: 'Good' },
        { value: 'fair', label: 'Fair' }, { value: 'poor', label: 'Poor' }, { value: 'dead', label: 'Dead' },
      ] },
      { name: 'dbh_cm', label: 'Diameter (cm)', type: 'number', hint: 'Diameter at breast height in centimetres.' },
      { name: 'height_m', label: 'Height (m)', type: 'number', hint: 'Estimated tree height in metres.' },
      { name: 'crown_condition', label: 'Crown notes', type: 'text', hint: 'Crown health and canopy condition.' },
      { name: 'date_recorded', label: 'Date recorded', type: 'date' },
      { name: 'collector_name', label: 'Recorded by', type: 'text' },
      { name: 'total_collections', label: 'Collections', type: 'int', hint: 'Number of seed collections from this tree (auto-updated).' },
      { name: 'last_collection_date', label: 'Last collected', type: 'date' },
      { name: 'observation_notes', label: 'Observations', type: 'textarea' },
    ], photos: 'optional' },
  { slug: 'seed-collections', title: 'Seed Collections', singular: 'seed collection', table: 'seed_collections', basePath: '/provenance/seed-collections', createRoles: STAFF, sources: true,
    statusColumn: 'status',
    transitions: [
      { from: ['collected'], to: 'registered', label: 'Mark registered', roles: STAFF },
      { from: ['registered'], to: 'fully_allocated', label: 'Fully allocated', roles: STAFF },
    ],
    fields: [
      { name: 'collection_date', label: 'Collection date', type: 'date', required: true },
      { name: 'collector_name', label: 'Collector', type: 'text', required: true },
      { name: 'collection_location', label: 'Collection place', type: 'text', required: true },
      COUNTY_FIELD,
      { name: 'estimated_quantity', label: 'Estimated quantity', type: 'number', required: true, min: 0.001, hint: 'Whole number for seeds. Kilograms can have decimals, for example 2.5.' },
      { name: 'unit_of_measurement', label: 'Unit', type: 'select', required: true, options: [{ value: 'seeds', label: 'Number of seeds' }, { value: 'kg', label: 'kg of seed' }] },
      { name: 'seed_maturity', label: 'Maturity observations', type: 'text', hint: 'Seed maturity and quality notes from the field.' },
      { name: 'collection_method', label: 'Collection method', type: 'select', options: [
        { value: 'hand_picked', label: 'Hand-picked from tree' }, { value: 'ground_collected', label: 'Collected from ground' },
        { value: 'pruning', label: 'Pruned branches' }, { value: 'mixed', label: 'Mixed methods' },
      ] },
      { name: 'collection_notes', label: 'Notes', type: 'textarea' },
    ], photos: 'optional' },
  { slug: 'seed-lots', title: 'Seed Lots', singular: 'seed lot', table: 'seed_lots', basePath: '/provenance/seed-lots', createRoles: STAFF, sources: true,
    autoFields: ['current_quantity'], lockedOnEdit: ['current_quantity', 'initial_quantity', 'unit_of_measurement'],
    statusColumn: 'status',
    transitions: [
      { from: ['collected'], to: 'received', label: 'Mark received', roles: STAFF },
      { from: ['received'], to: 'in_storage', label: 'Into storage', roles: STAFF },
      { from: ['in_storage', 'received'], to: 'allocating', label: 'Begin allocation', roles: STAFF },
      { from: ['allocating'], to: 'fully_allocated', label: 'Fully allocated', roles: STAFF },
      { from: ['fully_allocated', 'allocating'], to: 'exhausted', label: 'Mark exhausted', roles: STAFF, danger: true },
      { from: ['exhausted', 'fully_allocated', 'allocating', 'in_storage'], to: 'archived', label: 'Archive', roles: STAFF },
    ],
    fields: [
      { name: 'species', label: 'Species', type: 'text', required: true, defaultValue: SPECIES },
      { name: 'collection_id', label: 'Source collection', type: 'relation', relation: 'seed-collections', hint: 'The seed collection this lot came from.' },
      { name: 'collection_date', label: 'Collection date', type: 'date', required: true },
      { name: 'collection_location', label: 'Collection place', type: 'text', required: true, hint: 'Internal only. The public trace page does not show this.' },
      { name: 'initial_quantity', label: 'Initial quantity', type: 'number', required: true, min: 0.001, hint: 'Whole number for seeds. Kilograms can have decimals, for example 2.5.' },
      { name: 'current_quantity', label: 'Available quantity', type: 'number', hint: 'Starts equal to the initial quantity and is updated automatically as seed is allocated.' },
      { name: 'quantity_received', label: 'Quantity received', type: 'number', min: 0, hint: 'Actual quantity physically received (may differ from initial).' },
      { name: 'date_received', label: 'Date received', type: 'date' },
      { name: 'unit_of_measurement', label: 'Unit', type: 'select', required: true, options: [{ value: 'kg', label: 'kg of seed' }, { value: 'seeds', label: 'Number of seeds' }] },
      { name: 'storage_location', label: 'Storage location', type: 'text', hint: 'Where the seeds are physically stored.' },
      { name: 'storage_conditions', label: 'Storage conditions', type: 'text', hint: 'Temperature, humidity, container type.' },
      { name: 'quality_certification', label: 'Quality checks', type: 'text' },
      { name: 'provenance_notes', label: 'Provenance notes', type: 'textarea' },
      { name: 'processing_notes', label: 'Processing notes', type: 'textarea' },
    ], photos: 'optional' },
  { slug: 'allocations', title: 'Seed Allocations', singular: 'allocation', table: 'seed_lot_allocations', basePath: '/provenance/allocations', createRoles: STAFF, editRoles: [], // quantities are fixed once allocated; cancel and re-allocate instead
    statusColumn: 'status',
    transitions: [
      { from: ['pending'], to: 'confirmed', label: 'Confirm received', roles: [...STAFF, 'nursery_operator'] },
      { from: ['pending'], to: 'cancelled', label: 'Cancel allocation', roles: STAFF, danger: true },
    ],
    fields: [
      { name: 'seed_lot_id', label: 'Seed lot', type: 'relation', relation: 'seed-lots-available', required: true, hint: 'Only received lots with seed still available are listed.' },
      { name: 'nursery_id', label: 'Nursery', type: 'relation', relation: 'nurseries-approved', required: true, hint: 'Only approved nurseries can receive seed.' },
      { name: 'quantity_allocated', label: 'Quantity allocated', type: 'number', required: true, min: 0.001, hint: 'Must use the same unit as the seed lot. Whole number for seeds; kg can have decimals.' },
      { name: 'unit_of_measurement', label: 'Unit', type: 'select', required: true, options: [{ value: 'seeds', label: 'Number of seeds' }, { value: 'kg', label: 'kg of seed' }] },
      { name: 'allocation_date', label: 'Allocation date', type: 'date', required: true },
      { name: 'expected_activity', label: 'Expected activity', type: 'text', hint: 'What the nursery should do with these seeds.' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ] },
  { slug: 'nurseries', title: 'Nurseries', singular: 'nursery', table: 'nurseries', basePath: '/production/nurseries', createRoles: STAFF, statusColumn: 'approval_status',
    transitions: [
      { from: ['pending', 'rejected'], to: 'approved', label: 'Approve nursery', roles: STAFF },
      { from: ['pending', 'approved'], to: 'rejected', label: 'Reject', roles: STAFF, danger: true },
    ],
    fields: [
      { name: 'name', label: 'Nursery name', type: 'text', required: true },
      { name: 'general_location', label: 'General location', type: 'text', required: true },
      COUNTY_FIELD,
      { name: 'responsible_operator', label: 'Nursery operator', type: 'relation', relation: 'operators', hint: 'The person who runs this nursery. They can then record batches and stock for it.' },
      { name: 'capacity_seedlings', label: 'Capacity (seedlings/season)', type: 'int', hint: 'Maximum seedling production capacity per season.' },
      { name: 'mri_supported', label: 'Directly supported by MRI', type: 'select', defaultValue: 'false', options: [{ value: 'false', label: 'No' }, { value: 'true', label: 'Yes' }], hint: 'Yes if MRI gives this nursery direct support such as seed, planting tubes or technical guidance.' },
    ] },
  { slug: 'batches', title: 'Nursery Batches', singular: 'nursery batch', table: 'nursery_batches', basePath: '/production/batches', createRoles: [...STAFF, 'nursery_operator'], lockedOnEdit: ['nursery_id', 'seed_lot_id'],
    statusColumn: 'status', notesColumn: 'production_review_notes', reviewerColumn: 'production_reviewed_by',
    editWhen: ['allocated', 'received', 'sowing', 'growing', 'active'],
    transitions: [
      { from: ['allocated'], to: 'received', label: 'Confirm receipt', roles: [...STAFF, 'nursery_operator'] },
      { from: ['received'], to: 'sowing', label: 'Start sowing', roles: [...STAFF, 'nursery_operator'] },
      { from: ['sowing', 'active'], to: 'growing', label: 'Growing', roles: [...STAFF, 'nursery_operator'] },
      { from: ['growing'], to: 'ready', label: 'Ready for distribution', roles: [...STAFF, 'nursery_operator'] },
      { from: ['ready', 'growing', 'active'], to: 'exhausted', label: 'Mark exhausted', roles: STAFF, danger: true },
    ],
    fields: [
      { name: 'nursery_id', label: 'Nursery', type: 'relation', relation: 'nurseries-approved', required: true, hint: 'Only approved nurseries can receive seed.' },
      { name: 'seed_lot_id', label: 'Seed lot', type: 'relation', relation: 'seed-lots-available', required: true, hint: 'Only received lots with seed still available are listed.' },
      { name: 'seeds_sown', label: 'Seeds sown', type: 'int', required: true, min: 1 },
      { name: 'allocation_date', label: 'Allocation date', type: 'date', hint: 'When the seed lot was allocated to this nursery.' },
      { name: 'creation_date', label: 'Sown on', type: 'date' },
      { name: 'germination_count', label: 'Germinated', type: 'int', min: 0, hint: 'Number of seeds that germinated.' },
      { name: 'loss_count', label: 'Losses', type: 'int', min: 0, hint: 'Seedlings lost to disease, pests, weather, etc.' },
      { name: 'transplant_date', label: 'Transplant date', type: 'date', hint: 'When seedlings were transplanted to growing beds.' },
      { name: 'ready_count', label: 'Ready for distribution', type: 'int', min: 0, hint: 'Seedlings mature enough to distribute.' },
      { name: 'propagation_stage', label: 'Propagation stage', type: 'select', options: [
        { value: 'seed', label: 'Seed' }, { value: 'germinating', label: 'Germinating' },
        { value: 'seedling', label: 'Seedling' }, { value: 'transplanted', label: 'Transplanted' },
        { value: 'hardening', label: 'Hardening off' }, { value: 'ready', label: 'Ready' },
      ] },
      { name: 'production_status', label: 'Production report', type: 'select', options: [
        { value: 'draft', label: 'Draft' }, { value: 'submitted', label: 'Submitted for review' },
        { value: 'approved', label: 'Approved' }, { value: 'returned', label: 'Returned for correction' },
      ] },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ], photos: 'required' },
  { slug: 'distributions', title: 'Distributions', singular: 'distribution', table: 'distributions', basePath: '/production/distributions', createRoles: STAFF, statusColumn: 'status', editWhen: ['draft'], lockedOnEdit: ['source_batch_id'],
    transitions: [
      { from: ['draft'], to: 'approved', label: 'Approve', roles: STAFF },
      { from: ['approved'], to: 'dispatched', label: 'Dispatch everything now', roles: ['admin', 'coordinator', 'nursery_operator'] },
      { from: ['draft', 'approved'], to: 'cancelled', label: 'Cancel', roles: STAFF, danger: true },
    ],
    fields: [
      { name: 'source_batch_id', label: 'Nursery batch', type: 'relation', relation: 'batches', required: true, hint: 'Shows each batch with its current stock.' },
      { name: 'quantity', label: 'Seedlings', type: 'int', required: true, min: 1 },
      { name: 'recipient_id', label: 'Recipient grower', type: 'relation', relation: 'growers', hint: 'Growers see distributions addressed to them.' },
      { name: 'destination_site_id', label: 'Planting site', type: 'relation', relation: 'sites' },
      { name: 'intended_purpose', label: 'Purpose', type: 'text' },
      { name: 'request_date', label: 'Request date', type: 'date' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
      { name: 'stakeholder_id', label: 'Stakeholder', type: 'relation', relation: 'stakeholders' },
    ] },
  { slug: 'sites', title: 'Planting Sites', singular: 'planting site', table: 'planting_sites', basePath: '/restoration/sites', createRoles: [...STAFF, 'grower'], coords: true,
    fields: [
      { name: 'name', label: 'Site name', type: 'text', required: true },
      { name: 'general_location', label: 'General location', type: 'text', required: true },
      COUNTY_FIELD,
      { name: 'visibility_classification', label: 'Who may see this site', type: 'select', required: true, defaultValue: 'private',
        options: [{ value: 'private', label: 'Private (staff only)' }, { value: 'restricted', label: 'County shown publicly' }, { value: 'public', label: 'Public' }] },
      { name: 'habitat_notes', label: 'Habitat notes', type: 'textarea' },
    ] },
  { slug: 'events', title: 'Planting Events', singular: 'planting event', table: 'planting_events', basePath: '/restoration/events', createRoles: [...STAFF, 'grower'], coords: true, lockedOnEdit: ['site_id', 'distribution_id'],
    fields: [
      { name: 'site_id', label: 'Planting site', type: 'relation', relation: 'sites', required: true },
      { name: 'distribution_id', label: 'Distribution (optional)', type: 'relation', relation: 'distributions', hint: 'If chosen, the trees planted cannot exceed what was dispatched.' },
      { name: 'planting_date', label: 'Planting date', type: 'date', required: true },
      { name: 'species', label: 'Species', type: 'text', required: true, defaultValue: SPECIES },
      { name: 'quantity_planted', label: 'Trees planted', type: 'int', required: true, min: 1 },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ], photos: 'required' },
  { slug: 'survival', title: 'Survival Checks', singular: 'survival check', table: 'survival_checks', basePath: '/restoration/survival', createRoles: [...STAFF, 'verifier'], editRoles: [...STAFF, 'verifier'], lockedOnEdit: ['planting_event_id'], editWhen: ['submitted', 'requires_correction'],
    statusColumn: 'submission_status', notesColumn: 'verification_notes',
    transitions: [
      { from: ['submitted'], to: 'verified', label: 'Verify', roles: ['admin', 'verifier'] },
      { from: ['submitted'], to: 'requires_correction', label: 'Ask for correction', roles: ['admin', 'verifier'], needsNotes: true },
      { from: ['submitted'], to: 'rejected', label: 'Reject', roles: ['admin', 'verifier'], needsNotes: true, danger: true },
    ],
    fields: [
      { name: 'planting_event_id', label: 'Planting event', type: 'relation', relation: 'events', required: true },
      { name: 'inspection_date', label: 'Inspection date', type: 'date', required: true },
      { name: 'confirmed_alive', label: 'Confirmed alive', type: 'int', required: true, min: 0 },
      { name: 'confirmed_dead', label: 'Confirmed dead', type: 'int', required: true, min: 0 },
      { name: 'unresolved', label: 'Could not be confirmed', type: 'int', required: true, min: 0, hint: 'Not counted as alive or dead.' },
      { name: 'uninspected', label: 'Not inspected', type: 'int', required: true, min: 0, hint: 'If you checked only a sample, count every tree you did not check here. The four counts must add up to the number planted.' },
      { name: 'inspection_method', label: 'Method', type: 'select', required: true, options: METHODS },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ], photos: 'required' },
  { slug: 'requests', title: 'Seed Requests', singular: 'seed request', table: 'seed_requests', basePath: '/network/requests', createRoles: [],
    statusColumn: 'status', notesColumn: 'review_notes', reviewerColumn: 'reviewed_by',
    transitions: [
      { from: ['submitted'], to: 'under_review', label: 'Start review', roles: STAFF },
      { from: ['under_review'], to: 'approved', label: 'Approve', roles: STAFF },
      { from: ['under_review'], to: 'rejected', label: 'Reject', roles: STAFF, needsNotes: true, danger: true },
      { from: ['approved'], to: 'fulfilled', label: 'Mark fulfilled', roles: STAFF },
      { from: ['submitted', 'under_review', 'approved'], to: 'cancelled', label: 'Cancel', roles: STAFF, needsNotes: true, danger: true },
    ], fields: [
      { name: 'requester_name', label: 'Requester', type: 'text' },
      { name: 'email', label: 'Email', type: 'text' },
      { name: 'phone', label: 'Phone', type: 'text' },
      { name: 'is_organisation', label: 'Organisation?', type: 'select', options: [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }] },
      { name: 'organisation_name', label: 'Organisation name', type: 'text' },
      { name: 'organization_type', label: 'Organisation type', type: 'select', options: [
        { value: 'community_group', label: 'Community group' }, { value: 'school', label: 'School' },
        { value: 'ngo', label: 'NGO' }, { value: 'government', label: 'Government' },
        { value: 'private_landowner', label: 'Private landowner' }, { value: 'other', label: 'Other' },
      ] },
      { name: 'request_type', label: 'Request type', type: 'select', options: [
        { value: 'seedlings', label: 'Seedlings' }, { value: 'seeds', label: 'Seeds' }, { value: 'both', label: 'Both' },
      ] },
      { name: 'requested_quantity', label: 'Quantity requested', type: 'int' },
      { name: 'approved_quantity', label: 'Quantity approved', type: 'int', hint: 'Left empty means the full quantity was approved.' },
      { name: 'unit', label: 'Unit', type: 'text' },
      { name: 'species_preference', label: 'Species preference', type: 'text' },
      { name: 'intended_use', label: 'Intended use', type: 'textarea' },
      COUNTY_FIELD,
      { name: 'ward', label: 'Ward', type: 'text' },
      { name: 'destination_details', label: 'Destination details', type: 'textarea' },
      { name: 'land_area_acres', label: 'Land area (acres)', type: 'number' },
      { name: 'land_tenure', label: 'Land tenure', type: 'select', options: [
        { value: 'owned', label: 'Owned' }, { value: 'leased', label: 'Leased' },
        { value: 'communal', label: 'Communal' }, { value: 'government', label: 'Government' }, { value: 'other', label: 'Other' },
      ] },
      { name: 'desired_date', label: 'Desired date', type: 'date' },
      { name: 'nursery_details', label: 'Nursery details', type: 'textarea' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
      { name: 'reviewed_at', label: 'Reviewed at', type: 'date' },
      { name: 'distribution_id', label: 'Distribution', type: 'relation', relation: 'distributions' },
      { name: 'stakeholder_id', label: 'Stakeholder', type: 'relation', relation: 'stakeholders' },
    ] },
  { slug: 'members', title: 'Network Members', singular: 'application', table: 'member_applications', basePath: '/management/members', createRoles: [],
    statusColumn: 'status', notesColumn: 'review_notes', reviewerColumn: 'reviewed_by',
    transitions: [
      { from: ['pending'], to: 'approved', label: 'Approve', roles: STAFF },
      { from: ['pending'], to: 'rejected', label: 'Reject', roles: STAFF, needsNotes: true, danger: true },
    ], fields: [
      { name: 'full_name', label: 'Full name', type: 'text' },
      { name: 'email', label: 'Email', type: 'text' },
      { name: 'phone', label: 'Phone', type: 'text' },
      { name: 'applicant_type', label: 'Applicant type', type: 'select', options: [
        { value: 'individual', label: 'Individual' }, { value: 'organisation', label: 'Organisation' },
      ] },
      { name: 'organisation_name', label: 'Organisation name', type: 'text' },
      COUNTY_FIELD,
      { name: 'ward', label: 'Ward', type: 'text' },
      { name: 'location_details', label: 'Location details', type: 'textarea' },
      { name: 'experience_notes', label: 'Experience', type: 'textarea' },
      { name: 'participation_goal', label: 'Participation goal', type: 'textarea' },
      { name: 'reviewed_at', label: 'Reviewed at', type: 'date' },
      { name: 'stakeholder_id', label: 'Stakeholder', type: 'relation', relation: 'stakeholders' },
    ] },
  { slug: 'groves', title: 'Sponsor Groves', singular: 'grove', table: 'groves', basePath: '/impact/groves', createRoles: STAFF, statusColumn: 'is_published',
    transitions: [
      { from: ['draft'], to: 'published', label: 'Publish grove', roles: STAFF },
      { from: ['published'], to: 'draft', label: 'Unpublish', roles: STAFF, danger: true },
    ],
    fields: [
      { name: 'slug', label: 'Public address', type: 'text', required: true, hint: 'Lowercase letters, numbers and hyphens, for example my-mpingo-grove-1' },
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'sponsor_name', label: 'Sponsor', type: 'text' },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'planting_site_id', label: 'Planting site', type: 'relation', relation: 'sites' },
      { name: 'primary_planting_event_id', label: 'Planting event shown', type: 'relation', relation: 'events', hint: 'Only verified results from this planting are shown publicly.' },
    ] },
];

MODULES.push({ slug: 'resources', title: 'Resources', singular: 'resource', table: 'resources', basePath: '/management/resources', createRoles: STAFF,
  statusColumn: 'approval_status', reviewerColumn: 'reviewed_by',
  transitions: [
    { from: ['draft'], to: 'approved', label: 'Publish to the library', roles: STAFF },
    { from: ['approved'], to: 'draft', label: 'Take down', roles: STAFF, danger: true },
  ],
  fields: [
    { name: 'title', label: 'Title', type: 'text', required: true },
    { name: 'category', label: 'Category', type: 'text', hint: 'For example seed collection, nursery, planting, monitoring.' },
    { name: 'content_type', label: 'Type', type: 'select', required: true, options: [{ value: 'article', label: 'Article' }, { value: 'guide', label: 'Guide' }, { value: 'pdf', label: 'PDF' }, { value: 'video', label: 'Video' }, { value: 'external', label: 'External link' }] },
    { name: 'language', label: 'Language', type: 'select', required: true, defaultValue: 'en', options: [{ value: 'en', label: 'English' }, { value: 'sw', label: 'Kiswahili' }] },
    { name: 'body', label: 'Text', type: 'textarea', hint: 'For articles and guides.' },
    { name: 'external_url', label: 'Link', type: 'url', hint: 'A web address starting with https://' },
    { name: 'source_reference', label: 'Who reviewed or produced this', type: 'text', hint: 'Only publish guidance that MRI or a named expert has reviewed.' },
  ] });

MODULES.push({ slug: 'stakeholders', title: 'Stakeholders', singular: 'stakeholder', table: 'stakeholders', basePath: '/network/stakeholders', createRoles: STAFF,
  fields: [
    { name: 'name', label: 'Name', type: 'text', required: true, hint: 'Person or organisation name.' },
    { name: 'stakeholder_type', label: 'Type', type: 'select', required: true, options: [
      { value: 'individual', label: 'Individual' }, { value: 'school', label: 'School' },
      { value: 'community_group', label: 'Community group' }, { value: 'farmer_coop', label: 'Farmer co-op' },
      { value: 'ngo', label: 'NGO' }, { value: 'government', label: 'Government' },
      { value: 'nursery', label: 'Nursery' }, { value: 'sponsor', label: 'Sponsor' },
      { value: 'other', label: 'Other' },
    ] },
    { name: 'contact_person', label: 'Contact person', type: 'text', hint: 'If the stakeholder is an organisation, the person MRI talks to.' },
    { name: 'email', label: 'Email', type: 'text' },
    { name: 'phone', label: 'Phone', type: 'text' },
    COUNTY_FIELD,
    { name: 'ward', label: 'Ward', type: 'text' },
    { name: 'location_details', label: 'Location details', type: 'textarea' },
    { name: 'tags', label: 'Tags', type: 'text', hint: 'Comma-separated: returning, high-volume, government-partner, sponsor-prospect.' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
  ] });

export const getModule = (slug: string) => MODULES.find((m) => m.slug === slug);
export const COORD_BOX = { latMin: -12, latMax: 6, lngMin: 28, lngMax: 43 };

/** "murang_a" -> "Murang'a". Falls back to the stored text. */
export function countyLabel(v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  return KENYA_COUNTIES.find((c) => c.value === v)?.label ?? String(v);
}

/** Fields holding a seed quantity, per module. Seeds counted as a number must be whole; kilograms may have up to 3 decimals. */
export const SEED_QUANTITY_FIELDS: Record<string, string[]> = {
  'seed-collections': ['estimated_quantity'],
  'seed-lots': ['initial_quantity', 'quantity_received'],
  allocations: ['quantity_allocated'],
};

/** Returns an error message per field for seed quantities that do not fit their unit. */
export function checkSeedQuantities(slug: string, unit: unknown, values: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const name of SEED_QUANTITY_FIELDS[slug] ?? []) {
    const v = values[name];
    if (v === null || v === undefined || v === '') continue;
    const n = Number(v);
    if (!Number.isFinite(n)) continue;
    if (unit === 'seeds' && !Number.isInteger(n)) errors[name] = 'Seeds are counted in whole numbers. Use kg for a fraction.';
    else if (Math.abs(n * 1000 - Math.round(n * 1000)) > 1e-6) errors[name] = 'Use at most 3 decimal places.';
  }
  return errors;
}
