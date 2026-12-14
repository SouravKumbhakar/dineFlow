import { Providers } from '@web/app/Providers.tsx';
import { AppRouter } from '@web/app/AppRouter.tsx';

export default function App() {
  return (
    <Providers>
      <AppRouter />
    </Providers>
  );
}
