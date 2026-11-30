import { useEffect, useState } from 'react'
import { Card, Loader, SimpleGrid, Table, Title } from '@mantine/core'
import type { SystemInfo } from '../../../shared/types'

const gb = (bytes: number): string => `${(bytes / 1024 ** 3).toFixed(2)} GB`

export default function SystemInfoPage(): React.JSX.Element {
  const [info, setInfo] = useState<SystemInfo>()

  useEffect(() => {
    window.api.sys.info().then(setInfo)
  }, [])

  if (!info) return <Loader />

  const cards: [string, [string, string][]][] = [
    [
      'Operating system',
      [
        ['OS', `${info.osName} ${info.osVersion}`],
        ['Family', info.osFamily],
        ['Distribution', info.distribution],
        ['Architecture', info.arch]
      ]
    ],
    [
      'Hardware',
      [
        ['CPU', info.cpuModel],
        ['Cores', String(info.cpuCount)],
        ['Memory total', gb(info.totalMemory)],
        ['Memory free', gb(info.freeMemory)]
      ]
    ],
    [
      'Packages',
      [
        ['DEB support', info.supportsDeb ? 'yes' : 'no'],
        ['RPM support', info.supportsRpm ? 'yes' : 'no'],
        ['Package managers', info.packageManagers.join(', ') || '—']
      ]
    ],
    [
      'User',
      [
        ['Name', info.userName],
        ['Home', info.userHome]
      ]
    ]
  ]

  return (
    <SimpleGrid cols={{ base: 1, md: 2 }}>
      {cards.map(([title, rows]) => (
        <Card key={title} withBorder>
          <Title order={5} mb="xs">
            {title}
          </Title>
          <Table>
            <Table.Tbody>
              {rows.map(([k, v]) => (
                <Table.Tr key={k}>
                  <Table.Td c="dimmed" w="40%">
                    {k}
                  </Table.Td>
                  <Table.Td>{v}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>
      ))}
    </SimpleGrid>
  )
}
