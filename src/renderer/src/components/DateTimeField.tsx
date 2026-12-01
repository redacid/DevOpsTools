import { DateTimePicker, type DateTimePickerProps } from '@mantine/dates'
import { hour12 } from '../time'

type Props = Omit<DateTimePickerProps, 'value' | 'onChange'> & {
  /** "YYYY-MM-DDTHH:mm:ss", as from toPickerValue(); '' for empty. */
  value: string
  onChange: (value: string) => void
}

/** Date-time picker with seconds that follows the 12/24-hour setting. */
export default function DateTimeField({ value, onChange, ...rest }: Props): React.JSX.Element {
  return (
    <DateTimePicker
      withSeconds
      valueFormat={hour12 ? 'YYYY-MM-DD hh:mm:ss A' : 'YYYY-MM-DD HH:mm:ss'}
      timePickerProps={{ format: hour12 ? '12h' : '24h' }}
      value={value ? value.replace('T', ' ') : null}
      onChange={(v) => v && onChange(v.replace(' ', 'T'))}
      {...rest}
    />
  )
}
