import open from 'open'
import { feedback } from '../../../lib/cmds/feedback'

jest.mock('open')

test('feedback opens the survey in the browser', async () => {
  await feedback()
  expect(open).toHaveBeenCalledWith(
    'https://87dc93gvoy0.typeform.com/to/d1RgWfZX'
  )
})
