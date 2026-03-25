'use client';

import { useAppContext } from '../context/AppContext';

const STEPS = [
  { num: 1, label: '① Configure' },
  { num: 2, label: '② Context' },
  { num: 3, label: '③ Generate' },
  { num: 4, label: '④ Results' },
];

export default function StepsNav() {
  const { step, goStep } = useAppContext();

  return (
    <nav className="steps-nav">
      {STEPS.map(s => (
        <div
          key={s.num}
          className={`step-tab${step === s.num ? ' active' : ''}`}
          onClick={() => goStep(s.num)}
        >
          {s.label}
        </div>
      ))}
    </nav>
  );
}
