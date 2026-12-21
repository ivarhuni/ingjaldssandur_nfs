// The Spitfire's numbers, transcribed from design/spitfire-spec.json (spec
// version 2, revision 2.1: the lead ruling of 17 December 2026 keeps the crew
// at true size and scales the whole aeroplane by airframe_scale instead).
// test/spitfire-geometry.test.ts keeps every number here equal to the file.
//
// D-frame: x to starboard, y up from the thrust line, z aft (the nose points
// to -z), origin above the main axle. Level frame: the D-frame lifted so the
// main wheels touch y 0 with the thrust line level. The game builds the
// aeroplane in the level frame and scales it about that origin.
import { Matrix4, Quaternion, Vector3 } from 'three'

export const spitfireSpec = {
  spec_version: 2,
  decided: "2026-12-17",
  lead_ruling: {decided: "2026-12-17T23:13Z", airframe_scale: 1.08},
  key_dims: {
    length_m: 9.47,
    span_m: 11.23,
    height_over_prop_tail_down_m: 3.86,
    prop_diameter_m: 3.28,
    axle_y_m: -1.56,
    prop_plane_z_m: -1.96,
    spinner_tip_z_m: -2.64,
    spinner_base_r_m: 0.3,
    ground_pitch_deg: 12.2,
    main_wheel_diameter_m: 0.58,
    main_wheel_width_m: 0.17,
    track_m: 1.73,
    tailwheel_diameter_m: 0.2,
    tailwheel_contact: [6.12, -0.535],
  },
  fuselage_stations: [
    {z: -1.96, top: 0.28, bottom: -0.31, halfwidth: 0.3, exponent: 2},
    {z: -1.8, top: 0.31, bottom: -0.5, halfwidth: 0.34, exponent: 2},
    {z: -1.54, top: 0.33, bottom: -0.6, halfwidth: 0.37, exponent: 2},
    {z: -1.2, top: 0.34, bottom: -0.635, halfwidth: 0.4, exponent: 2.1},
    {z: -0.9, top: 0.34, bottom: -0.64, halfwidth: 0.42, exponent: 2.1},
    {z: -0.5, top: 0.34, bottom: -0.7, halfwidth: 0.44, exponent: 2.2},
    {z: 0, top: 0.345, bottom: -0.76, halfwidth: 0.44, exponent: 2.2},
    {z: 0.55, top: 0.375, bottom: -0.78, halfwidth: 0.42, exponent: 2.2},
    {z: 1.1, top: 0.28, bottom: -0.8, halfwidth: 0.39, exponent: 2.3, loft_top: 0.44},
    {z: 1.6, top: 0.28, bottom: -0.78, halfwidth: 0.38, exponent: 2.3, loft_top: 0.44},
    {z: 2.1, top: 0.28, bottom: -0.74, halfwidth: 0.36, exponent: 2.3, loft_top: 0.44},
    {z: 2.6, top: 0.34, bottom: -0.66, halfwidth: 0.33, exponent: 2.3, loft_top: 0.44},
    {z: 3.1, top: 0.46, bottom: -0.59, halfwidth: 0.3, exponent: 2.2},
    {z: 3.6, top: 0.53, bottom: -0.54, halfwidth: 0.275, exponent: 2.1},
    {z: 4.1, top: 0.49, bottom: -0.47, halfwidth: 0.245, exponent: 2.1},
    {z: 4.6, top: 0.48, bottom: -0.42, halfwidth: 0.205, exponent: 2},
    {z: 5.1, top: 0.46, bottom: -0.37, halfwidth: 0.165, exponent: 2},
    {z: 5.6, top: 0.4, bottom: -0.28, halfwidth: 0.125, exponent: 2},
    {z: 6.1, top: 0.34, bottom: -0.2, halfwidth: 0.085, exponent: 2},
    {z: 6.5, top: 0.3, bottom: -0.14, halfwidth: 0.05, exponent: 2},
    {z: 6.77, top: 0.22, bottom: -0.05, halfwidth: 0.015, exponent: 2},
  ],
  fuselage_notes: {
    sill_y: 0.28,
    front_opening_z: [1, 1.58],
    rear_opening_z: [2.2, 3],
    interior_tub_floor_y: -0.32,
    interior_colour: "#2b3440",
  },
  canopy: {
    sill_y: 0.28,
    hood_half_width_at_sill: 0.31,
    frame_width: 0.025,
    windscreen_fixed: [[0.55, 0.375], [0.72, 0.5], [0.97, 0.695]],
    front_hood_sliding: [[0.97, 0.695], [1.12, 0.71], [1.3, 0.71], [1.5, 0.685], [1.6, 0.63]],
    mid_section_fixed: {profile: [[1.6, 0.61], [2.15, 0.6]], half_width_at_sill: 0.29},
    rear_hood_sliding: [[2.15, 0.66], [2.27, 0.75], [2.45, 0.77], [2.75, 0.77], [3.05, 0.72], [3.3, 0.61], [3.5, 0.52]],
    front_slide_m: 0.52,
    rear_slide_m: 0.21,
    front_peak_y: 0.71,
    rear_peak_y: 0.77,
  },
  fin_rudder_side_profile: [
    [5.33, 0.53],
    [5.62, 0.8],
    [5.85, 1.144],
    [6.006, 1.328],
    [6.171, 1.456],
    [6.422, 1.362],
    [6.645, 1.037],
    [6.766, 0.695],
    [6.819, 0.33],
    [6.78, 0.06],
    [6.52, -0.14],
    [5.9, 0.1],
  ],
  rudder_hinge: [[6.13, 1.19], [6.09, 0.1]],
  tailplane: {
    half_span: 1.58,
    y: 0.29,
    le: [
      [0, 5.25],
      [0.55, 5.3],
      [0.77, 5.35],
      [0.95, 5.41],
      [1.07, 5.46],
      [1.18, 5.52],
      [1.29, 5.57],
      [1.38, 5.63],
      [1.42, 5.69],
      [1.49, 5.74],
      [1.51, 5.8],
      [1.54, 5.85],
      [1.58, 5.91],
    ],
    te: [[0, 6.42], [1.2, 6.42], [1.36, 6.35], [1.45, 6.3], [1.5, 6.24], [1.55, 6.19], [1.58, 6.1]],
    elevator_hinge_fraction: 0.52,
  },
  wing: {
    half_span: 5.615,
    root_chord: 2.55,
    z_ref: 0.345,
    ref_line_chord_fraction: 0.34,
    dihedral_deg: 6,
    incidence_root_deg: 2,
    incidence_tip_deg: -0.5,
    root_section: "NACA 2213",
    tip_section: "NACA 2209.4",
    y_spar_root: -0.681,
    stations: [
      {eta: 0, chord: 2.55, le_z: -0.522, te_z: 2.028, y: -0.681, thickness: 0.13, twist_deg: 2},
      {eta: 0.05, chord: 2.547, le_z: -0.521, te_z: 2.026, y: -0.651, thickness: 0.1282, twist_deg: 1.88},
      {eta: 0.1, chord: 2.537, le_z: -0.518, te_z: 2.02, y: -0.622, thickness: 0.1264, twist_deg: 1.75},
      {eta: 0.15, chord: 2.521, le_z: -0.512, te_z: 2.009, y: -0.592, thickness: 0.1246, twist_deg: 1.62},
      {eta: 0.2, chord: 2.498, le_z: -0.504, te_z: 1.994, y: -0.563, thickness: 0.1228, twist_deg: 1.5},
      {eta: 0.25, chord: 2.469, le_z: -0.494, te_z: 1.975, y: -0.533, thickness: 0.121, twist_deg: 1.38},
      {eta: 0.3, chord: 2.433, le_z: -0.482, te_z: 1.95, y: -0.504, thickness: 0.1192, twist_deg: 1.25},
      {eta: 0.35, chord: 2.389, le_z: -0.467, te_z: 1.922, y: -0.474, thickness: 0.1174, twist_deg: 1.12},
      {eta: 0.4, chord: 2.337, le_z: -0.45, te_z: 1.887, y: -0.445, thickness: 0.1156, twist_deg: 1},
      {eta: 0.45, chord: 2.277, le_z: -0.429, te_z: 1.848, y: -0.415, thickness: 0.1138, twist_deg: 0.88},
      {eta: 0.5, chord: 2.208, le_z: -0.406, te_z: 1.803, y: -0.386, thickness: 0.112, twist_deg: 0.75},
      {eta: 0.55, chord: 2.13, le_z: -0.379, te_z: 1.751, y: -0.356, thickness: 0.1102, twist_deg: 0.62},
      {eta: 0.6, chord: 2.04, le_z: -0.349, te_z: 1.691, y: -0.327, thickness: 0.1084, twist_deg: 0.5},
      {eta: 0.65, chord: 1.938, le_z: -0.314, te_z: 1.624, y: -0.297, thickness: 0.1066, twist_deg: 0.38},
      {eta: 0.7, chord: 1.821, le_z: -0.274, te_z: 1.547, y: -0.268, thickness: 0.1048, twist_deg: 0.25},
      {eta: 0.75, chord: 1.687, le_z: -0.228, te_z: 1.458, y: -0.238, thickness: 0.103, twist_deg: 0.12},
      {eta: 0.8, chord: 1.53, le_z: -0.175, te_z: 1.355, y: -0.209, thickness: 0.1012, twist_deg: 0},
      {
        eta: 0.85,
        chord: 1.343,
        le_z: -0.112,
        te_z: 1.232,
        y: -0.179,
        thickness: 0.0994,
        twist_deg: -0.12,
      },
      {eta: 0.9, chord: 1.112, le_z: -0.033, te_z: 1.079, y: -0.15, thickness: 0.0976, twist_deg: -0.25},
      {eta: 0.95, chord: 0.796, le_z: 0.074, te_z: 0.871, y: -0.12, thickness: 0.0958, twist_deg: -0.38},
      {eta: 1, chord: 0.1, le_z: 0.311, te_z: 0.411, y: -0.091, thickness: 0.094, twist_deg: -0.5},
    ],
    aileron: {eta: [0.46, 0.84], hinge_chord_fraction: 0.73},
    flap: {eta: [0.12, 0.45], hinge_chord_fraction: 0.64, deflection_deg: 85},
  },
  wing_check: {area_m2: 22.491, area_ft2: 242.09, published_area_ft2: 242.1},
  wing_fillet: {
    offset_m: {leading_edge: 0.05, max: 0.3, max_at_z: 1.9},
    radius_m: {leading_edge: 0.06, trailing_edge: 0.25},
    ends_at_z: 2.65,
  },
  control_surfaces: {
    aileron_deg: 14,
    elevator_deg: 12,
    rudder_deg: 10,
    flap_deg: 85,
    trailing_edge_min_thickness_m: 0.004,
  },
  gear: {
    pivot: [0.76, -0.66, 0.2],
    axle: [0.865, -1.56, 0],
    leg_length: 0.9279,
    wheel_diameter: 0.58,
    wheel_width: 0.17,
    rim_diameter: 0.33,
    track_m: 1.73,
  },
  gear_retraction: {
    starboard: {
      pivot: [0.76, -0.66, 0.2],
      axis: [-0.166, -0.232, 0.958],
      angle_deg: 98.37,
      wheel_centre_retracted: [1.644, -0.462, 0.401],
      axle_direction_retracted: [-0.114, 0.992, 0.048],
    },
    port: {
      pivot: [-0.76, -0.66, 0.2],
      axis: [0.166, -0.232, 0.958],
      angle_deg: -98.37,
      wheel_centre_retracted: [-1.644, -0.462, 0.401],
    },
    wrong_port_for_the_test: {lands_at: [0.155, -0.596, 0.057]},
    retracted_clearance_m: {tyre_to_lower_skin: 0.042, tyre_to_upper_skin: 0.047, required_min: 0.01},
    wing_at_retracted_centre: {upper_y: -0.319, lower_y: -0.606},
    wheel_well: {centre_abs_x: 1.644, centre_z: 0.401, radius: 0.31},
    timing_s: {retract: 2.4, extend: 2, port_leads_by: 0.25},
  },
  prop: {
    blades: 4,
    diameter: 3.28,
    hub_z: -1.96,
    spinner_length: 0.68,
    spinner_base_radius: 0.3,
    reduction: 0.42,
    drawn_blade_max_rad_s: 25,
    blade_fade_rad_s: [18, 40],
    disc_opacity: 0.38,
  },
  exhaust: {stacks_per_side: 6, z_first: -1.67, z_last: -0.72, y: 0.083, x: 0.4},
  carburettor_intake: {count: 1, x: 0, width: 0.28, z: [-1.2, -0.45], bottom_y: -0.9},
  radiators: {
    count: 2,
    abs_x: [0.8, 1.3],
    z: [0.5, 1.06],
    depth_below_wing_m: {mouth: 0.22, exit: 0.12},
    lip_rake_deg: 15,
    exit_flap_z: [0.94, 1.06],
  },
  mail_pod: {
    z: [-0.4, 1.55],
    bottom_y: -1.17,
    half_width: 0.34,
    colour: "medium_sea_grey",
    band: {colours: ["postal_red", "stripe_white"], z: [0.35, 0.75]},
    release_hook: "mail_pod_release",
    parcel_height_m: 1.76,
    release_clearance_m: 0.1,
  },
  aerial_mast: {base: [0, 0.5, 4], height: 0.62, rake_aft_deg: 8},
  crew: {
    arrangement: "tandem",
    pilot_seat: "front",
    passenger_seat: "rear",
    seat_group_scale: 1,
    aviator_unchanged: true,
    front_head_centre: [0, 0.49, 1.28],
    rear_head_centre: [0, 0.54, 2.6],
    measured_head_box_m_at_scale_1: {joi: [0.497, 0.415, 0.364], aron: [0.468, 0.385, 0.34]},
    node_names_kept: ["Jói", "Harness"],
  },
  name: {
    display_is: "Spitfire „Lundi“",
    display_en: "Spitfire “Lundi”",
    root_name: "Spitfire Mk IX · Lundi",
    default_livery: "dday",
    alternate_livery: "puffin",
  },
  palette: {
    dark_green: "#44553a",
    ocean_grey: "#74828c",
    medium_sea_grey: "#a9b0b3",
    sky: "#bfd0b0",
    stripe_white: "#d5d3ca",
    stripe_black: "#23262b",
    id_yellow: "#f5c22b",
    roundel_blue: "#02529c",
    roundel_red: "#dc1e35",
    roundel_white: "#e6e4dc",
    postal_red: "#dc1e35",
    cockpit_interior: "#2b3440",
    tyres: "#131722",
    prop_blades: "#1d2024",
    exhaust_metal: "#5b4a3e",
  },
  palette_lightness_Lstar: {
    dark_green: 34,
    ocean_grey: 53.6,
    medium_sea_grey: 71.4,
    sky: 81.5,
    stripe_white: 84.5,
    stripe_black: 15.1,
    id_yellow: 80.8,
    roundel_blue: 34.9,
    roundel_red: 47.5,
    roundel_white: 90.5,
    postal_red: 47.5,
    cockpit_interior: 21.4,
    tyres: 7.8,
    prop_blades: 12.1,
    exhaust_metal: 32.9,
  },
  markings: {
    wing_stripes: {
      count: 5,
      order_from_inboard: ["white", "black", "white", "black", "white"],
      width_m: 0.42,
      abs_x: [0.45, 2.55],
      surfaces: ["upper", "lower"],
    },
    fuselage_stripes: {
      count: 5,
      order_from_front: ["white", "black", "white", "black", "white"],
      width_m: 0.28,
      z: [3.4, 4.8],
    },
    sky_band: {z: [4.9, 5.18]},
    fuselage_roundel: {
      type: "C1",
      ratios: [3, 4, 8, 9],
      diameter: 0.8,
      centre_y: 0,
      centre_z: 4.1,
      radii_red_white_blue_yellow: [0.1333, 0.1778, 0.3556, 0.4],
    },
    upper_wing_roundel: {
      type: "C1",
      diameter: 1.4,
      eta: 0.6,
      abs_x: 3.37,
      z: 0.57,
      radii_red_white_blue_yellow: [0.2333, 0.3111, 0.6222, 0.7],
    },
    lower_wing_roundel: {
      type: "C",
      ratios: [3, 4, 8],
      diameter: 1,
      eta: 0.62,
      abs_x: 3.48,
      z: 0.57,
      radii_red_white_blue: [0.1875, 0.25, 0.5],
    },
    leading_edge_strip: {colour: "id_yellow", eta: [0.5, 0.98], width_each_surface_m: 0.1},
    fin_flag: {
      ratio_height_to_width: "18:25",
      size_m: [0.4, 0.288],
      centre_y: 0.64,
      centre_z: 5.86,
      white_cross_fraction_of_height: 0.2222222222222222,
      red_cross_fraction_of_height: 0.1111111111111111,
      blue: "#02529c",
      red: "#dc1e35",
    },
    lettering: {colour: "sky", max_height_m: 0.3, fit_box_m: [1.9, 0.3], centre_y: -0.06, centre_z: 2.1},
    nickname: {text: "Lundi", centre: [-0.44, 0.02, -0.2], size_m: [0.56, 0.28], tier: "should"},
    spinner: "sky",
    prop_tips: {colour: "id_yellow", length_m: 0.1},
  },
  liveries: {
    dday: {
      top_a: "dark_green",
      top_b: "ocean_grey",
      underside: "medium_sea_grey",
      camouflage: {soft_edge_m: 0.04},
      stripes: true,
      sky_band: true,
      roundels: true,
      fin_flag: true,
      lettering: true,
    },
    puffin: {
      top: "#1f4a80",
      underside: "#d5d3ca",
      split_y: -0.1,
      cheek_patch: "#d5d3ca",
      spinner_bands_tip_to_base: ["#f06a2a", "#f5c22b", "#7b95aa"],
      wheel_hubs: "#f06a2a",
      leading_edge_strip: "id_yellow",
      stripes: false,
      sky_band: false,
      fin_flag: true,
      lightness_Lstar: {top: 31.2, underside: 84.5},
    },
  },
  materials: {
    paint: {
      name: "Coach enamel",
      type: "MeshPhysicalMaterial",
      roughness: 0.58,
      metalness: 0.05,
      clearcoat: 0.25,
      clearcoat_roughness: 0.24,
      tune_on_sunset_stills: {clearcoat: [0.25, 0.45], roughness: [0.5, 0.58]},
    },
    metal: {name: "Polished alloy"},
    glass: {render_order: {crew: 0, prop_disc: 1, rear_glass: 2, front_glass: 3, flames: 4}},
  },
  textures: {
    high: {
      albedo: [2048, 2048],
      normal: [2048, 2048],
      normal_also_as: "clearcoatNormalMap",
      memory_mb_with_mips: 45,
    },
    medium: {albedo: [1024, 1024]},
    panel_lines: {width_texels: 3, albedo_darken: 0.08},
    none_of: ["rivets", "KTX2"],
    painter: {budget_ms: 250, cache_key: ["livery", "plate", "tier"]},
  },
  budgets: {
    high: {
      meshes_max_with_crew: 24,
      triangles_max_with_crew: 90000,
      airframe_triangles_max: 70000,
      effect_draws_max: 3,
    },
    medium: {airframe_triangles_max: 40000},
    low: {airframe_triangles_max: 22000, meshes_max_with_crew: 16},
    crew_triangles_measured: 19316,
    frame: {
      fps_floor: 100,
      fps_target: 120,
      rig_cpu_ms_max: 0.15,
      added_cpu_ms_max: 0.5,
      added_gpu_ms_max: 0.35,
    },
  },
  rig: {
    wing_flex: 0,
    rates: {normalise_rad_s: {bank: 1.2, pitch: 0.5, yaw: 0.6}, smoothing_s: 0.08},
    wheels: {spin_down_s: 1.5},
    state_inputs: ["phase", "goal.action", "progress", "height", "rotor", "boost", "speed", "pitch", "bank", "yaw", "landed"],
  },
  automation: {canopy: {reopen: "finisher"}, engine_start: {length_s: 1.6}},
  finisher: {
    victory_roll: false,
    timeline_s: {
      engine_run_down: [0, 1.8],
      front_hood_opens: [0.3, 1.5],
      rear_hood_opens: [0.55, 1.6],
      heads_turn_to_camera: [1.2, 2],
      burst: 1.9,
    },
    head_turn_limit_rad: 1.2,
    burst: {
      particles_high: 160,
      particles_low: 60,
      life_s: 1.6,
      colours: ["sky", "id_yellow", "stripe_white", "roundel_red", "roundel_blue"],
      draws: 1,
    },
    landing_light_flash: true,
  },
  sound: {
    rpm: {idle: 650, cruise_full_power: 2650, boost_adds: 350, max: 3000},
    at_max: {firing_hz: 300, blade_pass_hz: 84},
    whine: {from_power: 0.6, level_db_below_engine: 18},
    levels_dbfs_rms: {idle: -30, cruise: -23.5, boost: -21},
    cues: ["start", "run", "stop", "gear", "flaps", "canopy", "touchdown", "finish"],
  },
  camera: {
    body_factor: 1.21,
    was: 1.14,
    boost_pullback: {boom_gain: 0.06, from_boost: 0.15, to_boost: 0.8, ease_s: 0.4},
    horizon: "level",
    intro_view: {off_nose_deg: 35, eye_height_m: 1.2, distance_m: 9},
  },
  hooks: {
    spinner_tip: {d_frame: [0, 0, -2.64], level_frame: [0, 1.85, -2.64], three_point_frame: [0, 2.373, -2.251]},
    prop_hub: {d_frame: [0, 0, -1.96], level_frame: [0, 1.85, -1.96], three_point_frame: [0, 2.229, -1.586]},
    wingtip_streamer_starboard: {
      d_frame: [5.56, -0.097, 0.542],
      level_frame: [5.56, 1.753, 0.542],
      three_point_frame: [5.56, 1.605, 0.839],
    },
    wingtip_streamer_port: {
      d_frame: [-5.56, -0.097, 0.542],
      level_frame: [-5.56, 1.753, 0.542],
      three_point_frame: [-5.56, 1.605, 0.839],
    },
    nav_light_starboard_green: {
      d_frame: [5.58, -0.077, 0.253],
      level_frame: [5.58, 1.773, 0.253],
      three_point_frame: [5.58, 1.686, 0.561],
    },
    nav_light_port_red: {
      d_frame: [-5.58, -0.077, 0.253],
      level_frame: [-5.58, 1.773, 0.253],
      three_point_frame: [-5.58, 1.686, 0.561],
    },
    exhaust_row_starboard: {
      d_frame: [0.41, 0.083, -1.195],
      level_frame: [0.41, 1.933, -1.195],
      three_point_frame: [0.41, 2.148, -0.821],
    },
    exhaust_row_port: {
      d_frame: [-0.41, 0.083, -1.195],
      level_frame: [-0.41, 1.933, -1.195],
      three_point_frame: [-0.41, 2.148, -0.821],
    },
    head_front: {d_frame: [0, 0.49, 1.28], level_frame: [0, 2.34, 1.28], three_point_frame: [0, 2.023, 1.684]},
    head_rear: {d_frame: [0, 0.54, 2.6], level_frame: [0, 2.39, 2.6], three_point_frame: [0, 1.793, 2.985]},
    tailwheel_contact: {d_frame: [0, -0.535, 6.12], level_frame: [0, 1.315, 6.12], three_point_frame: [0, -0.001, 6.198]},
    fin_top: {d_frame: [0, 1.456, 6.17], level_frame: [0, 3.306, 6.17], three_point_frame: [0, 1.934, 6.668]},
    fin_flag_centre_starboard: {
      d_frame: [0.05, 0.64, 5.86],
      level_frame: [0.05, 2.49, 5.86],
      three_point_frame: [0.05, 1.202, 6.193],
    },
    fuselage_roundel_starboard: {
      d_frame: [0.245, 0, 4.1],
      level_frame: [0.245, 1.85, 4.1],
      three_point_frame: [0.245, 0.948, 4.337],
    },
    lettering_centre_starboard: {
      d_frame: [0.36, -0.06, 2.1],
      level_frame: [0.36, 1.79, 2.1],
      three_point_frame: [0.36, 1.312, 2.37],
    },
    nickname_emblem_port: {
      d_frame: [-0.44, 0.02, -0.2],
      level_frame: [-0.44, 1.87, -0.2],
      three_point_frame: [-0.44, 1.877, 0.138],
    },
    mail_pod_release: {d_frame: [0, -1.17, 0.55], level_frame: [0, 0.68, 0.55], three_point_frame: [0, 0.555, 0.62]},
    carburettor_intake_mouth: {d_frame: [0, -0.82, -1.2], level_frame: [0, 1.03, -1.2], three_point_frame: [0, 1.267, -1.017]},
    main_axle_starboard: {d_frame: [0.865, -1.56, 0], level_frame: [0.865, 0.29, 0], three_point_frame: [0.865, 0.29, 0]},
    gear_pivot_starboard: {
      d_frame: [0.76, -0.66, 0.2],
      level_frame: [0.76, 1.19, 0.2],
      three_point_frame: [0.76, 1.127, 0.386],
    },
    wheel_retracted_starboard: {
      d_frame: [1.644, -0.462, 0.401],
      level_frame: [1.644, 1.388, 0.401],
      three_point_frame: [1.644, 1.278, 0.624],
    },
    aerial_mast_base: {d_frame: [0, 0.5, 4], level_frame: [0, 2.35, 4], three_point_frame: [0, 1.458, 4.345]},
    starter_puff: {
      d_frame: [0.26, -0.34, -1.62],
      level_frame: [0.26, 1.51, -1.62],
      three_point_frame: [0.26, 1.825, -1.326],
    },
    finisher_burst_starboard: {d_frame: [1.9, 1.55, 0.6], level_frame: [1.9, 3.4, 0.6], three_point_frame: [1.9, 3.203, 1.244]},
    finisher_burst_port: {
      d_frame: [-1.9, 1.55, 0.6],
      level_frame: [-1.9, 3.4, 0.6],
      three_point_frame: [-1.9, 3.203, 1.244],
    },
  },
  revision: "2.1",
} as const

export type Vec = readonly [number, number, number]
export type Side = 1 | -1
const {key_dims: dims, gear_retraction: retraction} = spitfireSpec
export const deg = (d: number) => d * Math.PI / 180
export const airframeScale = spitfireSpec.lead_ruling.airframe_scale
/** Thrust line above the main wheel contact, level frame (1.85). */
export const levelLift = dims.main_wheel_diameter_m / 2 - dims.axle_y_m
/** The main axle in the level frame; the three-point attitude turns about it. */
export const axleLevel: Vec = [0, levelLift + dims.axle_y_m, 0]
export const groundPitch = deg(dims.ground_pitch_deg)
export const level = (p: Vec): [number, number, number] => [p[0], p[1] + levelLift, p[2]]

/** A level-frame point turned nose-up about the axle by angle (the three-point attitude by default). */
export function aboutAxle(p: Vec, angle = groundPitch): [number, number, number] {
  const y = p[1] - axleLevel[1], z = p[2]
  const c = Math.cos(angle), s = Math.sin(angle)
  return [p[0], axleLevel[1] + y * c - z * s, y * s + z * c]
}
export const threePoint = (d: Vec) => aboutAxle(level(d))

/**
 * One rigid rotation of leg, fairing and wheel about one axis through the
 * pivot, with no twist. Port is the mirror of the whole transform: the pivot
 * and the axis mirrored in x and the angle negated. travel 0 is down, 1 up.
 */
export function gearTransform(side: Side, travel: number) {
  const pose = side > 0 ? retraction.starboard : retraction.port
  const axis = new Vector3(...pose.axis).normalize()
  const angle = deg(pose.angle_deg) * travel
  return {pivot: new Vector3(...pose.pivot), axis, angle, rotation: new Quaternion().setFromAxisAngle(axis, angle)}
}
/** Where a D-frame point of the side's leg goes at the given travel. */
export function gearPoint(side: Side, travel: number, p: Vec) {
  const {pivot, rotation} = gearTransform(side, travel)
  return new Vector3(...p).sub(pivot).applyQuaternion(rotation).add(pivot)
}
/** The same motion as a matrix about the pivot, for the scene graph. */
export function gearMatrix(side: Side, travel: number) {
  const {pivot, rotation} = gearTransform(side, travel)
  return new Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z)
    .multiply(new Matrix4().makeRotationFromQuaternion(rotation))
    .multiply(new Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z))
}
