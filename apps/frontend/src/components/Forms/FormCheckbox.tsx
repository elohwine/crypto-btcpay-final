// interfaces
interface IProps {
  name: string;
  text: string;
  checked: boolean;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

const FormCheckbox: React.FC<IProps> = ({ name, text, onChange, checked }) => (
  <label className="checkbox-container">
    {text}
    <input
      value="1"
      id={name}
      name={name}
      type="checkbox"
      checked={checked}
      onChange={onChange}
    />
    <span className="checkmark" />
  </label>
);

export default FormCheckbox;
