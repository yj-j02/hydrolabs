import { useState } from 'react';
import { INITIAL_PROJECTS } from './data/initialProjects';
import type { Project } from './types/portfolio';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { FlagshipGeneral } from './components/FlagshipGeneral';
import { FlagshipTrading } from './components/FlagshipTrading';
import { PortfolioArchive } from './components/PortfolioArchive';
import { BrandPhilosophy } from './components/BrandPhilosophy';
import { MakerSection } from './components/MakerSection';
import { ProjectDetailModal } from './components/ProjectDetailModal';
import { Footer } from './components/Footer';

export function App() {
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const projects = INITIAL_PROJECTS;
  const generalProject = projects.find((p) => p.id === 'the-general') ?? projects[0];
  const tradingProject =
    projects.find((p) => p.id === 'hydro-quant') ??
    projects.find((p) => p.category === 'fintech');
  const liveCount = projects.filter((p) => p.status === 'LIVE').length;

  return (
    <div className="min-h-screen bg-white text-[#191F28]">
      <Navbar />

      <main>
        <HeroSection totalProjects={projects.length} liveCount={liveCount} />

        <FlagshipGeneral
          project={generalProject}
          onSelectProject={(proj) => setSelectedProject(proj)}
        />

        <FlagshipTrading
          project={tradingProject}
          onSelectProject={(proj) => setSelectedProject(proj)}
        />

        <PortfolioArchive
          projects={projects}
          onSelectProject={(proj) => setSelectedProject(proj)}
        />

        <BrandPhilosophy />

        <MakerSection totalProjects={projects.length} />
      </main>

      <Footer />

      <ProjectDetailModal
        project={selectedProject}
        onClose={() => setSelectedProject(null)}
      />
    </div>
  );
}

export default App;
