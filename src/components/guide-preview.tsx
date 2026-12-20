import { useState } from 'react'
import { ArrowRight, LockKeyhole } from 'lucide-react'
import { Modal } from './ui'
import { bottleSteps } from '@/lib/builds'
import { RECIPE_FOR, recipeById, stepInfo } from '@/lib/reform'
import { stepImage } from '@/lib/reform/card'
import type { Key } from '@/lib/catalog'

export function GuidePreview({
  id,
  name,
  member,
  close,
}: {
  id: Key
  name: string
  member: boolean
  close: () => void
}) {
  const [index, setIndex] = useState(0)
  const bottle = id === 'planter'
  const plan = recipeById(RECIPE_FOR[id])!
  const total = bottle ? bottleSteps.length - 1 : plan.steps.length
  const locked = index > 0 && !member
  const [title, text, , , warning] = bottleSteps[bottle ? index : 0]
  const step = bottle ? { title, how: [text], warning } : stepInfo(plan, index)
  const photo = bottle ? '/studio/step-' + (index + 1) + '.webp' : stepImage(plan.id, index + 1)
  return (
    <Modal key={index} title={name} close={close}>
      <div className="guidePreview">
        <div className="between" aria-live="polite">
          <strong>
            Step {index + 1} of {total}
          </strong>
          <progress value={index + 1} max={total} />
        </div>
        <div className="previewStage">
          <div inert={locked} className="stepContent">
            <img src={photo} alt="" />
            <h3>{step.title}</h3>
            {step.how.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
            {step.warning && <p className="safety">{step.warning}</p>}
          </div>
          {locked && (
            <div className="guideGate">
              <LockKeyhole size={30} />
              <h3>Sign in to continue</h3>
              <p>Pick up at step 2 in the 3D Workshop.</p>
              <a className="btn" href={'#signin/' + id}>
                Sign in <ArrowRight />
              </a>
              <a className="link underline" href={'#signup/' + id}>
                Create account
              </a>
            </div>
          )}
        </div>
        <div className="between">
          {index > 0 && (
            <button className="link" onClick={() => setIndex(index - 1)}>
              Previous
            </button>
          )}
          {!locked &&
            (index + 1 < total ? (
              <button className="btn hot ml-auto" onClick={() => setIndex(index + 1)}>
                Next step <ArrowRight />
              </button>
            ) : (
              <a className="btn" href={'#workshop/' + id}>
                Open 3D Workshop
              </a>
            ))}
        </div>
      </div>
    </Modal>
  )
}
