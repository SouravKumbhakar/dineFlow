import { Link } from 'react-router-dom';

export function SiteFooter({
  restaurantName = 'Royal Bistro',
  address,
  phone,
  email,
}: {
  restaurantName?: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
}) {
  return (
    <footer className="relative z-10 border-t border-[#F6F2EA]/10 bg-[#0F100E] text-[#A8A49B]">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <p className="font-serif text-2xl font-semibold text-[#F6F2EA]">{restaurantName}</p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed">
            {address ?? '14 Heritage Lane, Connaught Place, New Delhi 110001'}
          </p>
        </div>

        <div className="text-sm">
          <p className="font-semibold text-[#F6F2EA]">Explore</p>
          <ul className="mt-2.5 space-y-1.5">
            <li>
              <Link to="/menu" className="hover:text-[#EB8A32] transition-colors">
                Menu
              </Link>
            </li>
            <li>
              <Link to="/about" className="hover:text-[#EB8A32] transition-colors">
                About
              </Link>
            </li>
            <li>
              <Link to="/gallery" className="hover:text-[#EB8A32] transition-colors">
                Gallery
              </Link>
            </li>
            <li>
              <Link to="/contact" className="hover:text-[#EB8A32] transition-colors">
                Contact
              </Link>
            </li>
          </ul>
        </div>

        <div className="text-sm">
          <p className="font-semibold text-[#F6F2EA]">Reservations &amp; Staff</p>
          <p className="mt-2.5">{phone ?? '+91 11 4500 8900'}</p>
          <p className="mt-1">{email ?? 'reservations@royalbistro.in'}</p>
          <p className="mt-3">
            <Link to="/login" className="text-[#EB8A32] underline underline-offset-4">
              Staff &amp; Admin Portal
            </Link>
          </p>
        </div>
      </div>

      <div className="border-t border-[#F6F2EA]/6 px-6 py-5 text-center text-xs text-[#7E7A72]">
        &copy; {new Date().getFullYear()} {restaurantName} · Charcoal &amp; Copper Kitchen
      </div>
    </footer>
  );
}
