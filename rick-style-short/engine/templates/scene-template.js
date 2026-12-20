// Story-agnostic scene blueprint for any new true-story short.
export const sceneBlueprint = {
  slug: 'your-story-slug',
  title: 'The Object That Changed Everything',
  biome: 'autumn_valley',   // autumn_valley | snow_ridge | desert_canyon | harbor_deck | grand_hall | neon_alley
  mood: 'amber_sunset',     // warm_day | amber_sunset | cobalt_night | lantern_interior | emerald_storm | crimson_twist | golden_payoff | neon_alley
  signText: 'TOWN GATE',
  characters: [
    { name: 'lead', pos: [0, 0, 0.8], hat: 'aviator', coatColor: '#2B6E99', vestColor: '#FFB703', scarfColor: '#FF595E', expression: 'determined', pose: 'wave', scale: 1.0 },
  ],
  cameraKeyframes: [
    { t: 0.0, pos: [0.8, 2.2, 8.2], target: [0, 1.45, -1.0], fov: 44 },
    { t: 0.5, pos: [-1.1, 2.5, 6.2], target: [0.3, 1.5, -1.8], fov: 40 },
    { t: 1.0, pos: [0.2, 2.0, 4.9], target: [0, 1.55, -0.8], fov: 36 },
  ],
};
