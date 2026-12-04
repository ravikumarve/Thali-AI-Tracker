/**
 * Fixed mock thali used when MOCK_AI=true.
 *
 * It is returned as *model-shaped JSON text* on purpose: the mock goes
 * through the same parse → clamp → reference-check pipeline as a real Gemini
 * reply, so the UI can be built and tested without an API key (and so the
 * mock catches parser regressions too).
 */

export const MOCK_THALI_JSON = JSON.stringify({
  items: [
    {
      name: "Roti",
      local_name: "Roti / Chapati",
      portion_value: 2,
      portion_unit: "roti",
      grams: 80,
      calories: 208,
      protein_g: 5.6,
      carbs_g: 40,
      fat_g: 2.4,
      fiber_g: 4.8,
      confidence: 0.92,
    },
    {
      name: "Dal tadka",
      local_name: "Dal",
      portion_value: 1,
      portion_unit: "katori",
      grams: 180,
      calories: 182,
      protein_g: 9.1,
      carbs_g: 24,
      fat_g: 5.4,
      fiber_g: 6.2,
      confidence: 0.88,
    },
    {
      name: "Paneer butter masala",
      local_name: "Paneer makhani",
      portion_value: 1,
      portion_unit: "katori",
      grams: 160,
      calories: 246,
      protein_g: 11,
      carbs_g: 12,
      fat_g: 17,
      fiber_g: 2.1,
      confidence: 0.74,
    },
    {
      name: "Jeera rice",
      local_name: "Jeera chawal",
      portion_value: 1,
      portion_unit: "katori",
      grams: 150,
      calories: 210,
      protein_g: 4.2,
      carbs_g: 38,
      fat_g: 4.6,
      fiber_g: 1.2,
      confidence: 0.81,
    },
    {
      name: "Kachumber salad",
      local_name: "Kachumber",
      portion_value: 1,
      portion_unit: "plate",
      grams: 90,
      calories: 34,
      protein_g: 1.2,
      carbs_g: 6,
      fat_g: 0.3,
      fiber_g: 1.8,
      confidence: 0.9,
    },
  ],
  notes:
    "Mock estimate: AI is running in demo mode, so this thali is a fixed example.",
  needs_clarification: false,
  clarification_reason: null,
});
