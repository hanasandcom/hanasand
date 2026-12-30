import styles from './cartEdit.module.css'

const additions = [
    <><b>const</b> [qty, setQty] = <i>useState</i>(<em>2</em>)</>,
    <><b>const</b> total = price * qty</>,
    <><b>const</b> <i>add</i> = () <b>=&gt;</b> <i>setQty</i>(qty + <em>1</em>)</>,
    <><b>const</b> <i>remove</i> = () <b>=&gt;</b></>,
    <>  <i>setQty</i>(Math.<i>max</i>(<em>0</em>, qty - <em>1</em>))</>,
]

export function CartEdit({ progress }: { progress: number }) {
    const count = Math.min(additions.length, Math.floor(progress * 14))
    return (
        <div className='grid min-w-0 gap-4' data-cart-edit>
            <p><strong className='text-ui-danger'>Hanasand AI</strong> · Add quantity controls and update the total.</p>
            <pre className={styles.editor} aria-label='Changes to cart.tsx'>
                <code>
                    <span className={styles.removed}><span aria-hidden>−</span><s>const total = price</s></span>
                    {additions.map((line, index) => (
                        <span key={index} className={styles.added} aria-hidden={index >= count}>
                            <span aria-hidden>+</span>
                            <span>{line}{index === count - 1 && count < additions.length && <span className={styles.caret} />}</span>
                        </span>
                    ))}
                </code>
            </pre>
        </div>
    )
}
