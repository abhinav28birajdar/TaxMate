import { useId } from 'react';

// Original practice portraits. Keep the flat colours consistent in both themes.
export function Portrait({ client = false }: { client?: boolean }) {
  const clip = useId().replace(/[^A-Za-z0-9_-]/g, "");
  return <svg viewBox="0 0 180 180" fill="none" aria-hidden="true">
    <defs><clipPath id={clip}><circle cx="90" cy="90" r="89"/></clipPath></defs>
    <g clipPath={'url(#'+clip+')'} stroke="#142d29" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="90" cy="90" r="90" fill={client ? '#ffdbab' : '#d7d4ff'} stroke="none"/>
      {client ? <g>
        <path fill="#18362e" d="M50 93Q30 77 40 51C28 34 51 18 66 27Q81 4 100 22Q116 12 124 31Q147 29 144 54Q160 66 142 83L120 106Z"/>
        <path fill="#a3623f" d="M78 108L77 128L94 141L119 121L119 86Z"/>
        <path fill="#142d29" d="M77 114L77 129Q106 117 110 98Z"/>
        <path fill="#c58054" d="M54 55Q45 78 50 100Q53 126 83 121Q105 120 116 101Q139 103 136 84Q133 71 118 81L117 62Q111 47 97 45Q85 56 71 47Q65 57 54 55Z"/>
        <path d="M122 92Q123 84 129 86M59 69L69 67M85 68Q92 63 101 69M74 79L68 92L76 93"/>
        <path strokeWidth="5" d="M62 79V82M90 78V81"/>
        <path fill="#fff" d="M72 101Q84 102 93 95Q92 108 82 108Q76 108 72 101Z"/>
        <path fill="#20765b" d="M21 183Q28 132 76 124Q88 138 119 114Q160 119 173 183Z"/>
        <path fill="#ffecca" d="M61 129Q74 146 94 144Q118 141 130 118L119 114Q105 133 77 124Z"/>
        <path d="M51 178L54 158M137 176L134 154"/>
        <path stroke="#6ca28c" d="M51 38L62 36M80 31Q87 25 94 32M124 42Q132 43 130 53"/>
      </g> : <g>
        <path fill="#163831" d="M61 44Q31 48 38 84C43 104 17 106 24 127C8 149 47 174 86 150Q164 156 140 112Q129 102 133 77Q139 26 96 24Q75 18 61 44Z"/>
        <path fill="#163831" d="M62 49C31 50 25 18 51 13C69 8 87 28 73 41Z"/>
        <path fill="#ffba87" d="M65 83L64 123L93 152L109 133L103 96Z"/>
        <path fill="#142d29" d="M75 102Q82 117 107 124L103 102Z"/>
        <path fill="#ffc096" d="M123 57Q129 75 127 92Q126 119 101 116Q79 116 68 97C52 101 47 78 57 77Q62 75 66 80L70 67Q88 64 94 44Q108 62 123 57Z"/>
        <path d="M61 84L66 90M105 76L111 88L104 90M83 67Q88 62 96 65M114 65L121 67"/>
        <g fill="#142d29"><ellipse cx="93" cy="78" rx="1.4" ry="2.2"/><ellipse cx="117" cy="78" rx="1.4" ry="2.2"/></g>
        <path d="M91 97Q98 105 108 98"/>
        <path strokeWidth="2.2" d="M66 76L77 78M101 78Q105 75 109 78"/>
        <g strokeWidth="2.2"><circle cx="89" cy="79" r="12"/><circle cx="120" cy="78" r="11"/></g>
        <circle cx="62" cy="98" r="5" fill="#ffce58"/>
        <path fill="#f9f9eb" d="M26 185Q26 132 64 121L98 139L108 124Q146 125 165 185Z"/>
        <path fill="#38b987" d="M22 184Q27 127 57 125L89 178L89 186ZM161 183Q155 131 117 126L108 184Z"/>
        <path fill="#f9f9eb" d="M56 123L64 113L98 139L81 154ZM98 139L107 120L118 126L114 152Z"/>
        <path d="M98 140L99 181M45 180L47 162M137 161L141 179"/>
        <path stroke="#659184" d="M56 31Q48 30 51 23M55 64Q57 52 67 48M41 116L47 108"/>
      </g>}
    </g>
  </svg>;
}
