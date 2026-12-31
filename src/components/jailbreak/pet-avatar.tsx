export type PetId =
  | "microduck-classic"
  | "microduck-cloud"
  | "microduck-shadow"
  | "microduck-neon"
  | "puppy-miya"
  | "kitten-kita"
  | "mochi"
  | "shadow-cat"
  | "neon-fox"
  | "robo-pup"
  | "dragonling"
  | "penguin"
  | "unicorn"
  | "baby-t-rex"
  | "pastel-idol"
  | "cyber_bunny"

type Props = { petId: string; className?: string };

function Duck() {
  return (
    <>
      <span className="jb-duck-headphones" />
      <span className="jb-duck-crown">♛</span>
      <span className="jb-duck-shine" />
      <span className="jb-duck-eye left" />
      <span className="jb-duck-eye right" />
      <span className="jb-duck-beak" />
      <span className="jb-duck-hood" />
      <span className="jb-duck-wing" />
      <span className="jb-duck-chain">✦</span>
    </>
  );
}

function Miya() {
  return (
    <>
      <span className="jb-puppy-ear left" />
      <span className="jb-puppy-ear right" />
      <span className="jb-puppy-face" />
      <span className="jb-puppy-eye left" />
      <span className="jb-puppy-eye right" />
      <span className="jb-puppy-muzzle" />
      <span className="jb-puppy-nose" />
      <span className="jb-puppy-mouth" />
      <span className="jb-puppy-tongue" />
      <span className="jb-puppy-bow left">✿</span>
      <span className="jb-puppy-bow right">✿</span>
      <span className="jb-puppy-collar" />
      <span className="jb-puppy-tag">♥</span>
      <span className="jb-puppy-paw left" />
      <span className="jb-puppy-paw right" />
    </>
  );
}

function Kita() {
  return (
    <>
      <span className="jb-kitten-ear left" />
      <span className="jb-kitten-ear right" />
      <span className="jb-kitten-face" />
      <span className="jb-kitten-eye left" />
      <span className="jb-kitten-eye right" />
      <span className="jb-kitten-nose" />
      <span className="jb-kitten-mouth" />
      <span className="jb-kitten-whiskers left" />
      <span className="jb-kitten-whiskers right" />
      <span className="jb-kitten-bow">✿</span>
      <span className="jb-kitten-collar" />
      <span className="jb-kitten-bell">●</span>
      <span className="jb-kitten-paw left" />
      <span className="jb-kitten-paw right" />
    </>
  );
}

export function PetAvatar({ petId, className = "" }: Props) {
  if (petId === "puppy-miya") {
    return <div className={`jb-pet-avatar jb-pet-puppy ${className}`} aria-hidden="true"><Miya /></div>;
  }
  if (petId === "kitten-kita") {
    return <div className={`jb-pet-avatar jb-pet-kitten ${className}`} aria-hidden="true"><Kita /></div>;
  }
  if (petId === "mochi") {
    return <div className={`jb-pet-avatar jb-pet-mochi ${className}`} aria-hidden="true"><img src="/pets/mochi.png" alt="" draggable={false} /></div>;
  }
  const rosterSprites: Record<string, string> = {
    "microduck-classic": "/pets/microduck.png",
    "shadow-cat": "/pets/shadow-cat.png",
    "neon-fox": "/pets/neon-fox.png",
    "robo-pup": "/pets/robo-pup.png",
    "dragonling": "/pets/dragonling.png",
    "penguin": "/pets/penguin.png",
    "unicorn": "/pets/unicorn.png",
    "baby-t-rex": "/pets/baby-t-rex.png",
    "pastel-idol": "/pets/pastel-idol.png",
    "cyber_bunny": "/pets/cyber-bunny-glitch.png",
  };
  const rosterSprite = rosterSprites[petId];
  if (rosterSprite) {
    return (
      <div className={`jb-pet-avatar jb-pet-mochi jb-pet-roster jb-pet-${petId} ${className}`} aria-hidden="true">
        <img src={rosterSprite} alt="" draggable={false} />
      </div>
    );
  }
  return (
    <div className={`jb-duck jb-duck-${petId} ${className}`} aria-hidden="true">
      <Duck />
    </div>
  );
}
