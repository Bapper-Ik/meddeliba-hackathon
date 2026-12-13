import Link from "next/link";

export default function Home() {
  return (
    <>
      <section className="hero">
        <p className="eyebrow">Prescriptions, without the trek</p>
        <h1>
          One upload.
          <br />
          Every medicine, sourced.
        </h1>
        <p className="lede">
          In Nigeria a prescription often means walking from one pharmacy to the next, hoping
          each one has what the doctor ordered. medDeliba reads the prescription, asks the
          pharmacies near you what they actually have on the shelf right now, and gets the whole
          course to your door.
        </p>
        <div className="actions row">
          <Link className="button" href="/prescriptions/new">
            Upload a prescription
          </Link>
          <Link className="button ghost" href="/pharmacy">
            I run a pharmacy
          </Link>
        </div>
      </section>

      <section className="steps-grid">
        <article>
          <h2>1. Upload</h2>
          <p>Photograph the prescription. Nothing to type.</p>
        </article>
        <article>
          <h2>2. We read it</h2>
          <p>
            AI pulls out each drug, strength and quantity, and flags anything it is unsure about
            for you to confirm.
          </p>
        </article>
        <article>
          <h2>3. We ask</h2>
          <p>
            Nearby pharmacies that are online get the list and your scan. They answer line by
            line, with prices.
          </p>
        </article>
        <article>
          <h2>4. You choose</h2>
          <p>
            Compare who can fill the most of your prescription, at what price, and check out.
          </p>
        </article>
        <article>
          <h2>5. We deliver</h2>
          <p>A rider collects the package and you follow the order to your door in real time.</p>
        </article>
      </section>

      <section className="card mt-3">
        <div className="card-head">
          <div>
            <h2 className="mb-0">Why there is no stock catalogue</h2>
            <p className="tiny muted mb-0">The design decision this whole product rests on</p>
          </div>
          <span className="badge info">For pharmacies</span>
        </div>
        <p className="small muted mb-0">
          Asking pharmacies to keep a stock list current always fails: walk-in customers drain
          shelves minute to minute, so any list is wrong by lunchtime, and no owner will maintain
          it. medDeliba never claims to know what is on a shelf. It asks the pharmacist standing
          in front of it, for this prescription, right now — so the price a patient sees is true
          at the moment they pay.
        </p>
      </section>
    </>
  );
}
