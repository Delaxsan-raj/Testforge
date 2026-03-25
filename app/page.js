'use client';

import Header from './components/Header';
import StepsNav from './components/StepsNav';
import StepConfigure from './components/StepConfigure';
import StepContext from './components/StepContext';
import StepGenerate from './components/StepGenerate';
import StepResults from './components/StepResults';

export default function Home() {
  return (
    <>
      <Header />
      <StepsNav />
      <main>
        <StepConfigure />
        <StepContext />
        <StepGenerate />
        <StepResults />
      </main>
    </>
  );
}
