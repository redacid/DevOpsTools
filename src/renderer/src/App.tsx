import { useState, type ComponentType } from 'react'
import { AppShell, Burger, Group, NavLink, ScrollArea, Text, Title } from '@mantine/core'
import { useDisclosure } from '@mantine/hooks'
import {
  IconAntenna,
  IconBinary,
  IconColorPicker,
  IconCpu,
  IconFileCode,
  IconPackage,
  IconListDetails,
  IconNetwork,
  IconRegex,
  IconSettings,
  IconTransform,
  IconWorldSearch,
  type Icon
} from '@tabler/icons-react'
import SystemInfoPage from './pages/SystemInfoPage'
import LogsPage from './pages/LogsPage'
import SettingsPage from './pages/SettingsPage'
import TasksPage from './pages/tasks/TasksPage'
import SubnetCalculatorPage from './pages/tools/SubnetCalculatorPage'
import WhoisPage from './pages/tools/WhoisPage'
import Base64Page from './pages/tools/Base64Page'
import FormatConverterPage from './pages/tools/FormatConverterPage'
import RegexTesterPage from './pages/tools/RegexTesterPage'
import NumberBaseConverterPage from './pages/tools/NumberBaseConverterPage'
import SpiralAntennaPage from './pages/tools/SpiralAntennaPage'
import ColorPickerPage from './pages/tools/ColorPickerPage'
import SudoPrompt from './SudoPrompt'

interface Page {
  id: string
  label: string
  icon: Icon
  component: ComponentType
}

const SECTIONS: { title: string; pages: Page[] }[] = [
  {
    title: 'Installer',
    pages: [
      { id: 'packages', label: 'Packages', icon: IconPackage, component: TasksPage },
      { id: 'sysinfo', label: 'System information', icon: IconCpu, component: SystemInfoPage },
      { id: 'logs', label: 'Logs', icon: IconListDetails, component: LogsPage },
      { id: 'settings', label: 'Settings', icon: IconSettings, component: SettingsPage }
    ]
  },
  {
    title: 'Tools',
    pages: [
      {
        id: 'subnet',
        label: 'Subnet Calculator',
        icon: IconNetwork,
        component: SubnetCalculatorPage
      },
      { id: 'whois', label: 'WHOIS Lookup', icon: IconWorldSearch, component: WhoisPage },
      { id: 'base64', label: 'Base64 Tool', icon: IconTransform, component: Base64Page },
      { id: 'color', label: 'Color Picker', icon: IconColorPicker, component: ColorPickerPage },
      {
        id: 'converter',
        label: 'Format Converter',
        icon: IconFileCode,
        component: FormatConverterPage
      },
      { id: 'regex', label: 'Regex Tester', icon: IconRegex, component: RegexTesterPage },
      {
        id: 'numbase',
        label: 'Number Base Converter',
        icon: IconBinary,
        component: NumberBaseConverterPage
      },
      {
        id: 'antenna',
        label: 'Spiral Antenna Calculator',
        icon: IconAntenna,
        component: SpiralAntennaPage
      }
    ]
  }
]

const ALL_PAGES = SECTIONS.flatMap((s) => s.pages)

export default function App(): React.JSX.Element {
  const [activeId, setActiveId] = useState('packages')
  const [navOpened, { toggle }] = useDisclosure(true)
  const active = ALL_PAGES.find((p) => p.id === activeId) ?? ALL_PAGES[0]
  const Content = active.component

  return (
    <AppShell
      header={{ height: 48 }}
      navbar={{ width: 260, breakpoint: 0, collapsed: { desktop: !navOpened } }}
      padding="md"
    >
      <AppShell.Header>
        <Group h="100%" px="md" gap="sm">
          <Burger opened={navOpened} onClick={toggle} size="sm" />
          <Title order={4}>DevOps Tools</Title>
          <Text c="dimmed" size="sm">
            {active.label}
          </Text>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="xs">
        <ScrollArea>
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <Text size="xs" fw={700} c="dimmed" tt="uppercase" px="sm" mt="sm" mb={4}>
                {section.title}
              </Text>
              {section.pages.map((p) => (
                <NavLink
                  key={p.id}
                  label={p.label}
                  leftSection={<p.icon size={18} stroke={1.5} />}
                  active={p.id === activeId}
                  onClick={() => setActiveId(p.id)}
                />
              ))}
            </div>
          ))}
        </ScrollArea>
      </AppShell.Navbar>

      <AppShell.Main>
        <Content />
      </AppShell.Main>
      <SudoPrompt />
    </AppShell>
  )
}
