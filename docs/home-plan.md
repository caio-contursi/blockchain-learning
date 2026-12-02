# Home page

| Order and section | Purpose | Destination ownership |
| --- | --- | --- |
| 1. Hero | Give a new visitor a starting point. | The only hero action goes to `#comecar` to open the learning profile quiz. After completion, the same action reads **Refazer meu perfil** / **Retake my profile quiz**. |
| 2. Continue | Show the learning path and progress and resume the last lesson or lab. Hidden for visitors without progress. | One **Continuar** / **Continue** action to the last activity, such as `#aula-1`. If there is progress and no lesson or lab visit, offer `#aula-1`. |
| 3. Lab carousel | Preview all six workshops and let visitors open a specific experiment. | One deep link per slide to `#lab-hash`, `#lab-block`, `#lab-chain`, `#lab-distributed`, `#lab-tokens`, or `#lab-coinbase`. |
| 4. Teasers and “Você sabia?” | Offer three learning activities and a manually advanced fact. | One link per card to `#aula-1`, `#diagnostico-inicial`, or `#diagnostico-adaptativo`. The next-fact button changes the fact in place. |
| 5. Live demo | Let visitors change sample text and see the SHA-256 digest change locally. | The demo works in place. The carousel’s Hash slide owns the link to `#lab-hash`. |

When **Continue** takes a destination, keep the matching slide or teaser visible with its title and description and omit its action. The remaining cards still link to their own destinations. The home content leaves `#inicio`, `#diagnostico`, `#laboratorio`, and `#avaliacoes` to the top menu.

Give the panoramic SVG its declared 1600×720 dimensions. Give each carousel WebP its declared 800×500 dimensions and lazy loading. The brand links home from other routes.
