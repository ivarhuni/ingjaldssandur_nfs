/** The place somebody drove to, as a medal a child can read (show.css). */
export const medal = (place: number, i = 0, colour = 'transparent') => '<div class="show-medal" data-place="' + Math.min(4, place) + '" style="--seat:' + colour + ';--late:' + i * .16 + 's"><i></i><b>' + place + '</b></div>'
