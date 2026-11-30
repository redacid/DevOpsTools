import { useState, type ComponentType } from 'react'
import { AppShell, Burger, Group, NavLink, ScrollArea, Text, ThemeIcon, Title } from '@mantine/core'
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
  /** Mantine palette colour for the icon and active highlight. */
  color: string
}

const SECTIONS: { title: string; pages: Page[] }[] = [
  {
    title: 'Installer',
    pages: [
      { id: 'packages', label: 'Packages', icon: IconPackage, component: TasksPage, color: 'blue' },
      {
        id: 'sysinfo',
        label: 'System information',
        icon: IconCpu,
        component: SystemInfoPage,
        color: 'cyan'
      },
      { id: 'logs', label: 'Logs', icon: IconListDetails, component: LogsPage, color: 'indigo' },
      {
        id: 'settings',
        label: 'Settings',
        icon: IconSettings,
        component: SettingsPage,
        color: 'gray'
      }
    ]
  },
  {
    title: 'Tools',
    pages: [
      {
        id: 'subnet',
        label: 'Subnet Calculator',
        icon: IconNetwork,
        component: SubnetCalculatorPage,
        color: 'teal'
      },
      {
        id: 'whois',
        label: 'WHOIS Lookup',
        icon: IconWorldSearch,
        component: WhoisPage,
        color: 'violet'
      },
      {
        id: 'base64',
        label: 'Base64 Tool',
        icon: IconTransform,
        component: Base64Page,
        color: 'orange'
      },
      {
        id: 'color',
        label: 'Color Picker',
        icon: IconColorPicker,
        component: ColorPickerPage,
        color: 'pink'
      },
      {
        id: 'converter',
        label: 'Format Converter',
        icon: IconFileCode,
        component: FormatConverterPage,
        color: 'yellow'
      },
      {
        id: 'regex',
        label: 'Regex Tester',
        icon: IconRegex,
        component: RegexTesterPage,
        color: 'grape'
      },
      {
        id: 'numbase',
        label: 'Number Base Converter',
        icon: IconBinary,
        component: NumberBaseConverterPage,
        color: 'lime'
      },
      {
        id: 'antenna',
        label: 'Spiral Antenna Calculator',
        icon: IconAntenna,
        component: SpiralAntennaPage,
        color: 'red'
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
          <ThemeIcon variant="light" color={active.color} size="md" radius="md">
            <active.icon size={16} stroke={1.6} />
          </ThemeIcon>
          <Text c="dimmed" size="sm" ml={-4}>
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
                  leftSection={
                    <ThemeIcon variant="light" color={p.color} size={28} radius="md">
                      <p.icon size={18} stroke={1.6} />
                    </ThemeIcon>
                  }
                  color={p.color}
                  variant="light"
                  active={p.id === activeId}
                  style={{ borderRadius: 'var(--mantine-radius-md)' }}
                  mb={2}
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
