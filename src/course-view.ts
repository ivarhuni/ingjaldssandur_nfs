import { moving, type Moving } from './course-films'
import './course-view.css'

// The chosen course in the side panel: the course itself from the air and its
// set piece, with its figures along the foot and the best time in the corner.
export function courseView(shot: Moving | undefined, note: string, figures: readonly (readonly [string, string | number])[], record = '') {
  return `<div class="course-view" role="group" aria-label="${note.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${shot ? moving(shot) : ''}${record}
    ${figures.length ? `<div class="specs">${figures.map(([name, value]) => `<div>${name}<b>${value}</b></div>`).join('')}</div>` : ''}</div>`
}
