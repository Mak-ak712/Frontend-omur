import { useEffect, useState } from 'react'
import { listApiBranches, type ApiBranch } from '../api/branches.ts'

export function useCompanyBranches() {
  const [branches, setBranches] = useState<ApiBranch[]>([])

  useEffect(() => {
    let active = true
    listApiBranches()
      .then((records) => {
        if (active) setBranches(records)
      })
      .catch((error) => console.error('Could not load company branches.', error))
    return () => { active = false }
  }, [])

  return branches
}
