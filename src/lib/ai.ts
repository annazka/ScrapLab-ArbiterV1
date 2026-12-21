import { z } from 'zod'
import { conditions, ids, isTemplate, kinds, ops, recipes, validatePlan, type Key } from './catalog'

const short = z.string().min(1).max(300)
export const input = z.discriminatedUnion('task', [
  z.object({ task: z.literal('scan') }),
  z.object({ task: z.literal('verify'), id: z.string().max(60).refine(isTemplate) }),
  z.object({
    task: z.literal('suggest'),
    stock: z
      .array(
        z.object({
          category: z.enum(kinds),
          quantity: z.number().int().positive(),
          dimensions: z.string().max(100),
        }),
      )
      .max(50),
    preferences: z.object({
      tools: z.array(short).max(50),
      category: short,
      skill: short,
      minutes: z.number().nonnegative(),
    }),
  }),
  z.object({ task: z.literal('plan'), id: z.enum(ids), dimensions: z.string().max(100) }),
])
const photo = z
  .string()
  .min(15)
  .max(2800000)
  .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/)
export const payload = z.object({ request: input, image: photo.optional() })
export const detection = z.object({
  name: short,
  category: z.enum(kinds),
  quantity: z.number().int().min(1).max(10000),
  condition: z.enum(conditions),
  reusable: z.boolean(),
  hazards: short,
  center: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).optional(),
  /** Kotak di sekeliling benda, persen dari kiri atas foto. */
  box: z
    .object({
      left: z.number().min(0).max(100),
      top: z.number().min(0).max(100),
      right: z.number().min(0).max(100),
      bottom: z.number().min(0).max(100),
    })
    .optional(),
  applications: short,
  /** Perkiraan per item, dalam cm dan gram. 0 berarti tidak bisa diperkirakan. Bahan bulat: length = diameter. */
  size: z.object({
    length: z.number().min(0).max(500),
    width: z.number().min(0).max(500),
    height: z.number().min(0).max(500),
    confidence: z.enum(['high', 'medium', 'low']),
    basis: short,
  }),
  weight: z.number().min(0).max(100000),
})
export type Detection = z.infer<typeof detection>
export const responses = {
  scan: z.object({ items: z.array(detection).max(12) }),
  verify: z.object({
    assessment: short,
    visibleMaterials: z.array(short).max(10),
    inconsistencies: short,
  }),
  suggest: z.object({ projects: z.array(z.object({ id: short, reason: short })).max(3) }),
  plan: z.object({
    steps: z
      .array(
        z.object({
          object: short,
          operation: z.enum(ops),
          text: short,
          duration: z.number().min(1).max(7),
        }),
      )
      .min(1)
      .max(10),
  }),
}
export function buildPlan(id: Key, output: unknown) {
  const steps = responses.plan.parse(output).steps
  return validatePlan(
    id,
    steps.map((s, i) => ({ ...recipes[id].steps[i], ...s })),
  )
}
export type Ask = <T extends z.infer<typeof input>>(
  request: T,
  image?: string,
) => Promise<
  T['task'] extends 'plan' ? ReturnType<typeof buildPlan> : z.infer<(typeof responses)[T['task']]>
>
